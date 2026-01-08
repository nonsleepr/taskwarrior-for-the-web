import React from 'react';

interface LogoProps {
  variant?: 'mobile' | 'desktop';
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({ variant = 'desktop', className = '' }) => {
  if (variant === 'mobile') {
    // ASCII art for "TW" using block characters
    const asciiArt = [
      '░▀█▀░█░█',
      '░░█░░█▄█',
      '░░▀░░▀░▀'
    ];

    return (
      <svg
        viewBox="0 0 95 36"
        className={className}
        xmlns="http://www.w3.org/2000/svg"
      >
        {asciiArt.map((line, i) => (
          <text
            key={i}
            x="2"
            y={12 + i * 12}
            fontFamily="Courier New, Courier, monospace"
            fontSize="11"
            fontWeight="bold"
            fill="currentColor"
            style={{ letterSpacing: '0.05em', whiteSpace: 'pre' }}
            xmlSpace="preserve"
          >
            {line}
          </text>
        ))}
      </svg>
    );
  }

  // ASCII art for "Taskwarrior" using block characters - desktop version
  const asciiArt = [
    '▀█▀░█▀█░█▀▀░█░█░█░█░█▀█░█▀▄░█▀▄░▀█▀░█▀█░█▀▄',
    '░█░░█▀█░▀▀█░█▀▄░█▄█░█▀█░█▀▄░█▀▄░░█░░█░█░█▀▄',
    '░▀░░▀░▀░▀▀▀░▀░▀░▀░▀░▀░▀░▀░▀░▀░▀░▀▀▀░▀▀▀░▀░▀'
  ];

  return (
    <svg
      viewBox="0 0 430 36"
      className={className}
      xmlns="http://www.w3.org/2000/svg"
    >
      {asciiArt.map((line, i) => (
        <text
          key={i}
          x="2"
          y={12 + i * 12}
          fontFamily="Courier New, Courier, monospace"
          fontSize="11"
          fontWeight="bold"
          fill="currentColor"
          style={{ letterSpacing: '0.05em', whiteSpace: 'pre' }}
          xmlSpace="preserve"
        >
          {line}
        </text>
      ))}
    </svg>
  );
};
