const Lib = LibraryManager.library;

Lib.$ENV['TERM'] = 'xterm-256color';

function findFuncKeys(name) {
    return Object.keys(Lib).filter(k => k === name || k.startsWith(`${name}__`));
}

function deleteFuncKeys(name) {
    for (let k of findFuncKeys(name)) {
        delete Lib[k];
    }
}

function renameFuncKeys(name, newName) {
    for (let k of findFuncKeys(name)) {
        Lib[newName + k.slice(name.length)] = Lib[k];
        delete Lib[k];
    }
}


// Rename fd_read and its config to internal $xterm_pty_old_fd_read - we're going to wrap it.
renameFuncKeys('fd_read', '$xterm_pty_old_fd_read');

// Same for __syscall__newselect and __syscall_poll.
renameFuncKeys('__syscall__newselect', '$xterm_pty_old_newselect');
renameFuncKeys('__syscall_poll', '$xterm_pty_old_poll');

// Remove FS_stdin_getChar, its config and buffer altogether - we're going to implement higher-level bulk reading.
deleteFuncKeys('$FS_stdin_getChar');
deleteFuncKeys('$FS_stdin_getChar_buffer');
Lib.$TTY__deps = Lib.$TTY__deps.filter(d => d !== '$FS_stdin_getChar');

Object.assign(Lib, {
    $PTY_signalNameToCode: {
        "SIGINT": 2,
        "SIGQUIT": 3,
        "SIGTSTP": 20,
        "SIGWINCH": 28,
    },

    $PTY: `Module['pty']`,
    $PTY_sighandlerCalled: false,
    $PTY__deps: ['malloc', 'sigaction', 'raise', '$PTY_signalNameToCode', '$PTY_sighandlerCalled'],
    $PTY__postset: () => addAtInit(`
        var sigactionIndex = _malloc(256 /* sizeof(struct sigaction) */);
        PTY.onSignal((signalName) => {
            let signalCode = PTY_signalNameToCode[signalName];
#if ASSERTIONS
            assert(signalCode, \`Unsupported signal: \${signalCode}. Please report this error to xterm-pty.\`);
#endif

            // check if a signal handler will be called
            HEAP32[sigactionIndex >> 2] = -1;
            const ret = _sigaction(signalCode, 0, sigactionIndex);
            const sighandler = HEAP32[sigactionIndex >> 2];
            // SIG_DFL is 0 and SIG_IGN is -2 in Emscripten, so
            // a positive value should be a function
            if (sighandler > 0) {
                PTY_sighandlerCalled = true;
            }

            _raise(signalCode);
        });
    `),

    $PTY_pollTimeout: 0,

    $PTY_askToWaitAgain__deps: ['$PTY_pollTimeout', '$FS'],
    $PTY_askToWaitAgain: (timeout) => {
        PTY_pollTimeout = timeout;
        throw new FS.ErrnoError({{{ 1000 + cDefs.EAGAIN }}});
    },

    $PTY_waitForReadableWithCallback__deps: ['$PTY', '$PTY_pollTimeout', '$PTY_sighandlerCalled'],
    $PTY_waitForReadableWithCallback: (callback) => {
        if (PTY_pollTimeout === 0) {
            return callback(PTY.readable ? 0 /* ready */ : 2 /* timeout */);
        }
        let handlerReadable, handlerSignal, timeoutId;
        new Promise((resolve) => {
            handlerReadable = PTY.onReadable(() => resolve(0 /* ready */));

            handlerSignal = PTY.onSignal((signalName) => {
                const interrupt = PTY_sighandlerCalled;
                PTY_sighandlerCalled = false;
                if (interrupt) {
                    // when a signal handler is called, some IO-blocking syscalls like
                    // select(2) and read(2) should be interrupted by EINTR.
                    return resolve(1 /* interrupted */);
                }
            });

            if (PTY_pollTimeout >= 0) {
                // if negative timeout, don't stop early (in poll-like functions it means infinite wait),
                // otherwise wait specified number of ms.
                timeoutId = setTimeout(resolve, PTY_pollTimeout, 2 /* timeout */);
            }
        })
        .then(type => {
            handlerReadable.dispose();
            handlerSignal.dispose();
            // note: it's fine to call even with undefined timeoutId
            clearTimeout(timeoutId);
            callback(type);
        });
    },

    $PTY_handleSleep__deps: ['$Asyncify'],
    $PTY_handleSleep: 'Asyncify.handleSleep',

    $PTY_waitForReadable__deps: ['$PTY_waitForReadableWithCallback'],
    $PTY_waitForReadable: 'PTY_waitForReadableWithCallback',

    fd_read__deps: ['$PTY_handleSleep', '$PTY_waitForReadable', '$xterm_pty_old_fd_read'],
    // Note: intentionally using handleSleep instead of handleAsync as it can avoid pausing Wasm
    // when fd_read is invoked on non-TTY FDs, while Promises always pause.
    fd_read: (fd, iov, iovcnt, pnum) => PTY_handleSleep((wakeUp) => {
        let result = xterm_pty_old_fd_read(fd, iov, iovcnt, pnum);
        // Did this call return our variant of EAGAIN?
        // If so, that means it called into the PTY and the buffer was empty.
        if (result === {{{ 1000 + cDefs.EAGAIN }}}) {
            // Wait for the PTY to become readable and try again.
            PTY_waitForReadable((type) => {
                switch (type) {
                    case 0: /* ready */
                        const inner = xterm_pty_old_fd_read(fd, iov, iovcnt, pnum);
                        if (inner == {{{ 1000 + cDefs.EAGAIN }}}) {
                          // Despite the fact that we are in the readable state,
                          // TTY.read returned our variant of EAGAIN again.
                          // This means that a readable state was due to EOF.
                          // Therefore, we return 0 to indicate that
                          // it has successfully read 0 bytes (i.e., EOF).
                          HEAP32[(pnum)>>2] = 0;
                          wakeUp(0);
                        } else {
                          wakeUp(inner);
                        }
                        break;
                    case 1: /* interrupted */
                        wakeUp({{{ cDefs.EINTR }}});
                        break;
                    case 2: /* timeout */
                        wakeUp(0);
                        break;
                }
	    });
        } else {
            wakeUp(result);
        }
    }),
    fd_read__async: true,

    $PTY_wrapPoll__deps: ['$PTY_waitForReadable', '$PTY_handleSleep'],
    $PTY_wrapPoll: (impl) => PTY_handleSleep((wakeUp) => {
        let result = impl();
        // Did this call return our variant of EAGAIN?
        // If so, that means it called into the PTY and the buffer was empty.
        if (result === -{{{ 1000 + cDefs.EAGAIN }}}) {
            // Wait for the PTY to become readable and try again.
            PTY_waitForReadable(type => {
                switch (type) {
                    case 0: /* ready */
                        wakeUp(impl());
                        break;
                    case 1: /* interrupted */
                        wakeUp(-{{{ cDefs.EINTR }}});
                        break;
                    case 2: /* timeout */
                        wakeUp(0);
                        break;
                }
            });
        } else {
            wakeUp(result);
        }
    }),

    __syscall__newselect__deps: ['$xterm_pty_old_newselect', '$PTY_wrapPoll'],
    __syscall__newselect: (nfds, readfds, writefds, exceptfds, timeout) => (
        PTY_wrapPoll(() => xterm_pty_old_newselect(nfds, readfds, writefds, exceptfds, timeout))
    ),
    __syscall__newselect__async: true,

    __syscall_poll__deps: ['$xterm_pty_old_poll', '$PTY_wrapPoll'],
    __syscall_poll: (fds, nfds, timeout) => PTY_wrapPoll(() => xterm_pty_old_poll(fds, nfds, timeout)),
    __syscall_poll__async: true,
});

// Override default TTY ops to use our PTY.
// Doing this at compile-time reduces amount of generated unused JS.
Lib.$TTY__deps.push('$PTY', '$PTY_askToWaitAgain');

let outputTtyOps = {
    put_char: () => {
#if ASSERTIONS
        abort('Individual put_char should never be called - please raise a bug against xterm-pty');
#endif
    },

    fsync: () => {},
};

Object.assign(Lib.$TTY.default_tty_ops, {
    ioctl_tcgets: () => {
        const termios = PTY.ioctl('TCGETS');
        const data = {
            c_iflag: termios.iflag,
            c_oflag: termios.oflag,
            c_cflag: termios.cflag,
            c_lflag: termios.lflag,
            c_cc: termios.cc,
        }
        return data;
    },

    ioctl_tcsets: (_tty, _optional_actions, data) => {
        PTY.ioctl('TCSETS', {
            iflag: data.c_iflag,
            oflag: data.c_oflag,
            cflag: data.c_cflag,
            lflag: data.c_lflag,
            cc: data.c_cc,
        });
        return 0;
    },

    ioctl_tiocgwinsz: () => PTY.ioctl('TIOCGWINSZ').reverse(),

    get_char: () => {
#if ASSERTIONS
        abort('Individual get_char should never be called - please raise a bug against xterm-pty');
#endif
    },

    ...outputTtyOps,
});

Lib.$TTY.default_tty1_ops = outputTtyOps;

Object.assign(Lib.$TTY.stream_ops, {
    read: (stream, buffer, offset, length) => {
        let readBytes = PTY.read(length);
        if (length && !readBytes.length) {
            PTY_askToWaitAgain(-1);
        }
        buffer.set(readBytes, offset);
        return readBytes.length;
    },

    write: (stream, buffer, offset, length) => {
        // Note: default `buffer` is for some reason `HEAP8` (signed), while we want unsigned `HEAPU8`.
        if (buffer === HEAP8) {
            buffer = HEAPU8;
        } else if (!(buffer instanceof Uint8Array)) {
            throw new Error(`Unexpected buffer type: ${buffer.constructor.name}`);
        }
        PTY.write(Array.from(buffer.subarray(offset, offset + length)));
        return length;
    },

    poll: (stream, timeout) => {
        if (!PTY.readable && timeout) {
            PTY_askToWaitAgain(timeout);
        }
        return (PTY.readable ? {{{ cDefs.POLLIN }}} : 0) | (PTY.writable ? {{{ cDefs.POLLOUT }}} : 0);
    },
});
