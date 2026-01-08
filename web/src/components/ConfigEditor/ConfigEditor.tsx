import React, { useCallback } from 'react';
import Editor from 'react-simple-code-editor';

// Solarized theme that matches the app
const solarizedDarkTheme = {
  plain: {
    color: '#839496',
    backgroundColor: '#002b36',
  },
  styles: [
    {
      types: ['comment'],
      style: { color: '#586e75', fontStyle: 'italic' as const },
    },
    {
      types: ['property'],
      style: { color: '#268bd2' },
    },
    {
      types: ['operator'],
      style: { color: '#93a1a1' },
    },
    {
      types: ['string'],
      style: { color: '#2aa198' },
    },
    {
      types: ['boolean', 'number'],
      style: { color: '#d33682' },
    },
  ],
};

const solarizedLightTheme = {
  plain: {
    color: '#657b83',
    backgroundColor: '#fdf6e3',
  },
  styles: [
    {
      types: ['comment'],
      style: { color: '#93a1a1', fontStyle: 'italic' as const },
    },
    {
      types: ['property'],
      style: { color: '#268bd2' },
    },
    {
      types: ['operator'],
      style: { color: '#586e75' },
    },
    {
      types: ['string'],
      style: { color: '#2aa198' },
    },
    {
      types: ['boolean', 'number'],
      style: { color: '#d33682' },
    },
  ],
};

interface ConfigEditorProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
}

// Custom tokenizer for taskrc format
const tokenize = (code: string) => {
  const lines = code.split('\n');
  return lines.map(line => {
    const tokens: Array<{ types: string[]; content: string }> = [];
    
    // Check if it's a comment
    if (line.trim().startsWith('#')) {
      tokens.push({ types: ['comment'], content: line });
      return tokens;
    }
    
    // Check for key=value pattern
    const match = line.match(/^([a-zA-Z_][\w.]*)(\s*=\s*)(.*)$/);
    if (match) {
      tokens.push({ types: ['property'], content: match[1] });
      tokens.push({ types: ['operator'], content: match[2] });
      
      // Check if value is boolean or number
      const value = match[3];
      if (/^(true|false|yes|no|on|off)$/i.test(value.trim())) {
        tokens.push({ types: ['boolean'], content: value });
      } else if (/^-?\d+(\.\d+)?$/.test(value.trim())) {
        tokens.push({ types: ['number'], content: value });
      } else {
        tokens.push({ types: ['string'], content: value });
      }
      return tokens;
    }
    
    // Plain text (empty lines, etc.)
    tokens.push({ types: ['plain'], content: line });
    return tokens;
  });
};

export const ConfigEditor: React.FC<ConfigEditorProps> = ({
  value,
  onChange,
  disabled = false,
  className = '',
}) => {
  // Detect dark mode
  const isDarkMode = () => {
    if (typeof window !== 'undefined') {
      return document.documentElement.classList.contains('dark') ||
        window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  };

  const theme = isDarkMode() ? solarizedDarkTheme : solarizedLightTheme;

  const highlightCode = useCallback((code: string) => {
    const tokens = tokenize(code);
    
    return (
      <>
        {tokens.map((lineTokens, lineIndex) => (
          <div key={lineIndex} className="table-row">
            <span className="table-cell text-right pr-4 select-none text-muted-foreground/50 w-10 text-xs">
              {lineIndex + 1}
            </span>
            <span className="table-cell">
              {lineTokens.map((token, tokenIndex) => {
                let color = theme.plain.color;
                const style = theme.styles.find(s => 
                  s.types.some(t => token.types.includes(t))
                );
                if (style) {
                  color = style.style.color || color;
                }
                
                return (
                  <span
                    key={tokenIndex}
                    style={{
                      color,
                      fontStyle: style?.style.fontStyle,
                    }}
                  >
                    {token.content}
                  </span>
                );
              })}
            </span>
          </div>
        ))}
      </>
    );
  }, [theme]);

  return (
    <div 
      className={`relative border-2 border-border overflow-auto ${className}`}
      style={{ backgroundColor: theme.plain.backgroundColor }}
    >
      <Editor
        value={value}
        onValueChange={onChange}
        highlight={highlightCode}
        padding={12}
        disabled={disabled}
        className="font-mono text-xs sm:text-sm min-h-full"
        style={{
          fontFamily: '"Courier New", "Courier", "Lucida Console", "Monaco", monospace',
          backgroundColor: theme.plain.backgroundColor,
          color: theme.plain.color,
          minHeight: '100%',
        }}
        textareaClassName="focus:outline-none"
      />
    </div>
  );
};
