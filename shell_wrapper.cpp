////////////////////////////////////////////////////////////////////////////////
//
// Shell wrapper for Taskwarrior WebAssembly
// Provides an interactive shell that runs taskwarrior commands in a loop
//
////////////////////////////////////////////////////////////////////////////////

#include <cmake.h>
// cmake.h include header must come first

#include <Context.h>
#include <rust/cxx.h>
#include <signal.h>

#ifdef __EMSCRIPTEN__
#include <emscripten.h>
#include <emscripten/bind.h>
#endif

#include <cstring>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

// Signal handler for Ctrl+C (SIGINT)
// This flag is set by the signal handler and checked in the main loop
static volatile bool interrupted = false;

void handleSignal(int sig) {
    if (sig == SIGINT) {
        interrupted = true;
        // Don't let the signal propagate - we handle it ourselves
        // This prevents exit(130) from being called
    }
}

// Sync filesystem to persistent storage (IDBFS)
void syncFilesystem() {
#ifdef __EMSCRIPTEN__
    EM_ASM(
        // Sync from memory to IndexedDB
        FS.syncfs(false, function(err) {
            if (err) {
                console.error('Error syncing filesystem:', err);
            }
        });
    );
#endif
}

// Parse a command line into argc/argv
std::vector<std::string> parseCommandLine(const std::string& line) {
    std::vector<std::string> args;
    
    std::istringstream iss(line);
    std::string token;
    while (iss >> token) {
        args.push_back(token);
    }
    
    return args;
}

// Forward declaration
int executeCommand(std::string cmd);

// Execute a single taskwarrior command and return output as string
// If returnOutput is false, output goes to stdout/stderr (PTY)
// If returnOutput is true, output is captured and returned
std::string executeCommandForOutput(std::string cmd) {
    // Capture both stdout and stderr
    std::stringstream stdout_buffer;
    std::stringstream stderr_buffer;
    std::streambuf* old_stdout = std::cout.rdbuf(stdout_buffer.rdbuf());
    std::streambuf* old_stderr = std::cerr.rdbuf(stderr_buffer.rdbuf());
    
    // Execute command
    executeCommand(cmd);
    
    // Restore stdout and stderr
    std::cout.rdbuf(old_stdout);
    std::cerr.rdbuf(old_stderr);
    
    // Combine stderr and stdout (stderr first, as errors are usually more important)
    std::string result;
    std::string stderr_str = stderr_buffer.str();
    std::string stdout_str = stdout_buffer.str();
    
    if (!stderr_str.empty()) {
        result += stderr_str;
        if (!stdout_str.empty() && stderr_str.back() != '\n') {
            result += "\n";
        }
    }
    if (!stdout_str.empty()) {
        result += stdout_str;
    }
    
    return result;
}

// Execute a single taskwarrior command
// Returns: exit status (0 = success, 130 = interrupted, other = error)
int executeCommand(std::string cmd) {
    // Parse command line
    std::vector<std::string> args = parseCommandLine(cmd);
    
    // If empty or not "task", we could handle it here, but the JS side
    // should probably handle "task" prefix logic or we just assume everything is a task command?
    // The original shell required "task" prefix. Let's keep that flexibility.
    
    if (args.empty()) return 0;
    
    // Simple check for "task" prefix to match original behavior
    // If the user types "task list", we want to execute it.
    // If they type "list", we might want to support that too eventually, but stick to "task" for now.
    // Actually, let's just pass whatever arguments are given to the Context.
    // But wait, Context expects argv[0] to be the program name ("task").
    // So if the user types "add foo", we need to prepend "task".
    // If the user types "task add foo", we use it as is.
    
    // For the JS shell, let's assume the user inputs the full command including "task".
    // This allows for potential future expansion to other commands.
    
    int status = 0;
    
    // Reset interrupted flag before command execution
    interrupted = false;
    
    // Convert vector to argc/argv
    int argc = args.size();
    std::vector<const char*> argv;
    for (const auto& arg : args) {
        argv.push_back(arg.c_str());
    }
    
    try {
        // Create a new context for this command
        Context globalContext;
        Context::setContext(&globalContext);
        
        status = Context::getContext().initialize(argc, argv.data());
        if (status == 0) {
            status = Context::getContext().run();
        }
    }
    catch (int exitCode) {
        // Catch exit codes thrown by the program (normal termination)
        status = exitCode;
    }
    catch (const std::string& error) {
        std::cerr << error << "\n";
        status = -1;
    }
    catch (const rust::Error& err) {
        std::cerr << err.what() << "\n";
        status = -1;
    }
    catch (const std::exception& error) {
        std::cerr << "Error: " << error.what() << "\n";
        status = -3;
    }
    
    // Check one more time if we were interrupted during execution
    if (interrupted) {
        status = 130;
    }
    
    // Sync filesystem after every command to ensure data persistence
    syncFilesystem();
    
    return status;
}

// Embind binding
EMSCRIPTEN_BINDINGS(shell_module) {
    emscripten::function("executeCommand", &executeCommand);
    emscripten::function("executeCommandForOutput", &executeCommandForOutput);
}

////////////////////////////////////////////////////////////////////////////////
int main(int, const char**) {
    // Set up signal handlers
    signal(SIGPIPE, SIG_IGN);
    signal(SIGINT, handleSignal);
    
    // We don't run a loop here anymore.
    // The runtime stays alive because of NO_EXIT_RUNTIME=1 (set in CMake)
    // or explicit emscripten_exit_with_live_runtime() if needed.
    
    std::cout << "Taskwarrior WASM Runtime Initialized.\n";
    
    return 0;
}

////////////////////////////////////////////////////////////////////////////////