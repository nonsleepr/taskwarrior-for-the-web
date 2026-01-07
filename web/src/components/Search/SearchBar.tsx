import React, { useRef } from 'react';
import { X } from 'lucide-react';

interface SearchBarProps {
  tokens: string[];
  onTokensChange: (tokens: string[]) => void;
  inputValue: string;
  onInputChange: (value: string) => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  tokens,
  onTokensChange,
  inputValue,
  onInputChange
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleRemoveToken = (index: number) => {
    const newTokens = [...tokens];
    newTokens.splice(index, 1);
    onTokensChange(newTokens);
    inputRef.current?.focus();
  };

  const parseInput = (text: string): { extracted: string[], remaining: string } => {
    const extracted: string[] = [];
    let current = '';
    let context: 'NORMAL' | 'QUOTE_SINGLE' | 'QUOTE_DOUBLE' | 'REGEX' = 'NORMAL';
    let escaped = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];

      if (escaped) {
        current += char;
        escaped = false;
        continue;
      }

      if (char === '\\') {
        current += char;
        escaped = true;
        continue;
      }

      switch (context) {
        case 'NORMAL':
          if (char === ' ') {
            if (current) {
              extracted.push(current);
              current = '';
            }
          } else if (char === '"') {
            current += char;
            context = 'QUOTE_DOUBLE';
          } else if (char === "'") {
            current += char;
            context = 'QUOTE_SINGLE';
          } else if (char === '/') {
            current += char;
            context = 'REGEX';
          } else {
            current += char;
          }
          break;

        case 'QUOTE_DOUBLE':
          current += char;
          if (char === '"') context = 'NORMAL';
          break;

        case 'QUOTE_SINGLE':
          current += char;
          if (char === "'") context = 'NORMAL';
          break;

        case 'REGEX':
          current += char;
          if (char === '/') context = 'NORMAL';
          break;
      }
    }

    // If we are still in a special context, or just have text, it remains in the input
    // unless we explicitly hit Enter, but this parser is for "space" detection.
    // Actually, if we hit space in NORMAL mode, we extract.
    // If we end with a space, the current is empty, so remaining is empty.
    // If we end with text, that text is remaining.
    
    // However, the requirement says "until the 'end of token' is detected (a space...)".
    // So if I type "status:pending ", it should tokenize "status:pending".
    
    return { extracted, remaining: current };
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !inputValue && tokens.length > 0) {
      handleRemoveToken(tokens.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (inputValue.trim()) {
        onTokensChange([...tokens, inputValue.trim()]);
        onInputChange('');
      }
    } else if (e.key === ' ') {
      // Check if we can tokenize
      // We need to check if the space completes a token
      // The simple check is: does the parser extract something if we add a space?
      // Actually, we can just parse the current input + the space (which is about to be added? no, keydown is before).
      // Better: check the input value.
      
      // If we are in a regex or quote, space is valid content.
      // Let's use our parser on the current input.
      // If the parser says "remaining" is empty (meaning we just finished a token?), no.
      
      // Let's try a different approach:
      // On change, we parse. If we extract tokens, we update tokens and keep remaining.
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    
    // If the last char is a space, try to tokenize
    if (val.endsWith(' ') && val.length > inputValue.length) {
       // User typed a space
       const { extracted, remaining } = parseInput(val);
       if (extracted.length > 0) {
         onTokensChange([...tokens, ...extracted]);
         onInputChange(remaining);
         return;
       }
    }
    
    onInputChange(val);
  };

  return (
    <div
      className="flex flex-wrap items-center gap-2 p-2 bg-card border border-border rounded-lg focus-within:ring-2 focus-within:ring-accent focus-within:border-transparent cursor-text"
      onClick={() => inputRef.current?.focus()}
    >
      {tokens.map((token, index) => (
        <span
          key={`${token}-${index}`}
          className="flex items-center gap-1 px-2 py-1 bg-highlight text-accent text-sm rounded-full"
        >
          <span>{token}</span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              handleRemoveToken(index);
            }}
            className="p-0.5 hover:bg-surface rounded-full transition-colors"
          >
            <X size={14} />
          </button>
        </span>
      ))}
      
      <input
        ref={inputRef}
        type="text"
        value={inputValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        className="flex-1 min-w-[120px] outline-none text-sm bg-transparent text-primary placeholder-secondary"
        placeholder={tokens.length === 0 ? "Filter tasks..." : ""}
      />
    </div>
  );
};