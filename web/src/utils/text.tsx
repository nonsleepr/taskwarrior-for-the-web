import React from 'react';

export const Linkify: React.FC<{ text: string }> = ({ text }) => {
  if (!text) return null;

  // Regex to find URLs
  // Supports http, https, ftp, mailto, and custom schemes like obsidian://
  const urlRegex = /([a-z][a-z0-9+.-]*:)(\/\/)?([^\s"<>]+)/gi;

  const matches = text.match(urlRegex);

  if (!matches) {
    return <>{text}</>;
  }

  // This is a simplified approach. For robust linkification, we might want to use a library.
  // But since we want to match the legacy regex, let's try to replicate it.
  
  // The split/match approach above is tricky with capturing groups.
  // Let's iterate through matches instead.

  const elements: React.ReactNode[] = [];
  let lastIndex = 0;

  // Reset regex state
  urlRegex.lastIndex = 0;
  
  let match;
  // We need to use exec in a loop
  // Re-create regex with global flag if not already (it is)
  const regex = /([a-z][a-z0-9+.-]*:)(\/\/)?([^\s"<>]+)/gi;

  while ((match = regex.exec(text)) !== null) {
    // Add text before match
    if (match.index > lastIndex) {
      elements.push(text.substring(lastIndex, match.index));
    }

    const url = match[0];
    elements.push(
      <a
        key={match.index}
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        className="text-blue-600 hover:underline"
        onClick={(e) => e.stopPropagation()}
      >
        {url}
      </a>
    );

    lastIndex = regex.lastIndex;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    elements.push(text.substring(lastIndex));
  }

  return <>{elements}</>;
};