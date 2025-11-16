import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import { useTheme } from '../context/ThemeContext';
import config from '../config';
import './AIChat.css';

function AIChat({ onAnalysisUpdate, onClose, isFloating = false }) {
  const { isDarkMode } = useTheme();
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: '👋 Hi! I\'m your AI analysis assistant. Ask me to analyze data, generate insights, or create custom visualizations. For example:\n\n• "Show me the most negative topics this week"\n• "Compare sentiment trends for innovation and belonging"\n• "What are the top concerns this month?"\n• "Generate insights for the last 7 days"'
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);
  const chatRef = useRef(null);
  const [position, setPosition] = useState(null); // Initialize as null, will be set when floating
  const [isDragging, setIsDragging] = useState(false);
  const dragStartPos = useRef(null);
  const dragStartMouse = useRef(null);
  
  // Initialize position when floating window opens
  useEffect(() => {
    if (isFloating && position === null) {
      const width = window.innerWidth;
      const height = window.innerHeight;
      const chatWidth = 400;
      const chatHeight = 600;
      const margin = 20;
      
      // Calculate position ensuring window is fully visible
      // Prefer bottom-right, but ensure it fits
      let x = width - chatWidth - margin;
      let y = height - chatHeight - margin - 80; // Reserve space for floating button
      
      // Ensure position is within bounds
      if (x < margin) {
        x = margin;
      }
      if (y < margin) {
        y = margin;
      }
      
      // Final bounds check
      x = Math.max(margin, Math.min(x, width - chatWidth - margin));
      y = Math.max(margin, Math.min(y, height - chatHeight - margin - 80));
      
      setPosition({ x, y });
    } else if (!isFloating && position !== null) {
      // Reset position when closing
      setPosition(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFloating]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Drag functionality
  useEffect(() => {
    if (!isFloating || !isDragging) return;

    const handleMouseMove = (e) => {
      if (!chatRef.current || !dragStartPos.current || !dragStartMouse.current) return;
      
      // Calculate new position based on mouse movement
      const deltaX = e.clientX - dragStartMouse.current.x;
      const deltaY = e.clientY - dragStartMouse.current.y;
      
      const newX = dragStartPos.current.x + deltaX;
      const newY = dragStartPos.current.y + deltaY;
      
      // Constrain to viewport with margin
      const margin = 20;
      const chatWidth = chatRef.current.offsetWidth;
      const chatHeight = chatRef.current.offsetHeight;
      const maxX = window.innerWidth - chatWidth - margin;
      const maxY = window.innerHeight - chatHeight - margin;
      
      setPosition({
        x: Math.max(margin, Math.min(newX, maxX)),
        y: Math.max(margin, Math.min(newY, maxY))
      });
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    // Prevent text selection while dragging
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'grabbing';

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [isDragging, isFloating]);

  // Handle window resize to keep chat window in viewport
  useEffect(() => {
    if (!isFloating || !chatRef.current) return;

    const handleResize = () => {
      const margin = 20;
      const chatWidth = chatRef.current.offsetWidth;
      const chatHeight = chatRef.current.offsetHeight;
      const maxX = window.innerWidth - chatWidth - margin;
      const maxY = window.innerHeight - chatHeight - margin;
      
      setPosition(prev => ({
        x: Math.max(margin, Math.min(prev.x, maxX)),
        y: Math.max(margin, Math.min(prev.y, maxY))
      }));
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [isFloating]);

  const handleMouseDown = (e) => {
    if (!isFloating || !chatRef.current || !position) return;
    
    // Only allow dragging from header, not from buttons
    if (e.target.closest('button')) {
      return;
    }
    
    e.preventDefault();
    e.stopPropagation();
    
    // Get current position from DOM to avoid state sync issues
    const rect = chatRef.current.getBoundingClientRect();
    
    // Store initial positions
    dragStartPos.current = { 
      x: rect.left, 
      y: rect.top 
    };
    dragStartMouse.current = { 
      x: e.clientX, 
      y: e.clientY 
    };
    setIsDragging(true);
  };

  const handleSend = async () => {
    if (!input.trim() || loading) return;

    const userMessage = {
      role: 'user',
      content: input.trim()
    };

    // Add user message to state first for immediate UI update
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);

    try {
      // Send conversation history BEFORE adding the current message to avoid duplication
      // Include last 5 messages (excluding the one we just added)
      const historyForContext = messages.slice(-5);
      
      const response = await axios.post(`${config.API_URL}/api/ai-analysis/chat`, {
        message: userMessage.content,
        conversation_history: historyForContext // Send previous messages for context
      });

      const assistantMessage = {
        role: 'assistant',
        content: response.data.response,
        analysisData: response.data.analysis_data,
        visualizationConfig: response.data.visualization_config,
        aiInsights: response.data.ai_insights || [],
        aiSummary: response.data.ai_summary || ''
      };

      setMessages(prev => [...prev, assistantMessage]);

      // Trigger page update if analysis data is provided
      // COMMENTED OUT: Disable page view switching after chat bot queries
      // if (response.data.analysis_data && onAnalysisUpdate) {
      //   onAnalysisUpdate(response.data.analysis_data, response.data.visualization_config);
      // }
    } catch (error) {
      console.error('Error sending message:', error);
      const errorMessage = {
        role: 'assistant',
        content: 'Sorry, I encountered an error processing your request. Please try again.',
        error: true
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const clearChat = () => {
    setMessages([
      {
        role: 'assistant',
        content: '👋 Chat cleared! How can I help you analyze your data today?'
      }
    ]);
  };

  const chatClassName = `ai-chat ${isDarkMode ? 'dark' : ''} ${isFloating ? 'floating' : ''}`;
  const chatStyle = isFloating && position ? {
    position: 'fixed',
    left: `${position.x}px`,
    top: `${position.y}px`,
    zIndex: 1000,
    width: '400px',
    maxWidth: 'calc(100vw - 100px)',
    height: '600px',
    maxHeight: 'calc(100vh - 100px)',
    boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
  } : {};

  return (
    <div 
      ref={chatRef}
      className={chatClassName}
      style={chatStyle}
    >
      <div 
        className="chat-header"
        onMouseDown={handleMouseDown}
        style={{ cursor: isFloating ? (isDragging ? 'grabbing' : 'grab') : 'default' }}
      >
        <div className="chat-title">
          <span className="chat-icon">🤖</span>
          <h3>AI Analysis Assistant</h3>
        </div>
        <div className="header-actions">
          <button className="clear-btn" onClick={clearChat} title="Clear chat">
            🗑️
          </button>
          {isFloating && onClose && (
            <button className="close-btn" onClick={onClose} title="Close">
              ✕
            </button>
          )}
        </div>
      </div>

      <div className="chat-messages">
        {messages.map((message, index) => (
          <div key={index} className={`message ${message.role}`}>
            <div className="message-avatar">
              {message.role === 'user' ? '👤' : '🤖'}
            </div>
            <div className="message-content">
              <div className="message-text">
                {message.content.split('\n').map((line, i) => {
                  // Handle headings
                  if (line.startsWith('## ')) {
                    return <h3 key={i} className="message-heading">{line.replace('## ', '')}</h3>;
                  }
                  
                  // Handle empty lines
                  if (line.trim() === '') {
                    return <br key={i} />;
                  }
                  
                  // Process inline markdown formatting (bold, italic, etc.)
                  const processInlineMarkdown = (text) => {
                    const parts = [];
                    let lastIndex = 0;
                    // Match **bold** or *italic*
                    const markdownRegex = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`)/g;
                    let match;
                    
                    while ((match = markdownRegex.exec(text)) !== null) {
                      // Add text before the match
                      if (match.index > lastIndex) {
                        parts.push(text.substring(lastIndex, match.index));
                      }
                      
                      // Add the formatted content
                      if (match[1].startsWith('**') && match[1].endsWith('**')) {
                        // Bold: **text**
                        parts.push(<strong key={`bold-${match.index}`}>{match[2]}</strong>);
                      } else if (match[1].startsWith('*') && match[1].endsWith('*') && !match[1].startsWith('**')) {
                        // Italic: *text*
                        parts.push(<em key={`italic-${match.index}`}>{match[3]}</em>);
                      } else if (match[1].startsWith('`') && match[1].endsWith('`')) {
                        // Code: `text`
                        parts.push(<code key={`code-${match.index}`}>{match[4]}</code>);
                      }
                      
                      lastIndex = match.index + match[0].length;
                    }
                    
                    // Add remaining text
                    if (lastIndex < text.length) {
                      parts.push(text.substring(lastIndex));
                    }
                    
                    // If no markdown was found, return original text
                    return parts.length > 0 ? parts : text;
                  };
                  
                  // Handle numbered lists
                  if (line.match(/^\d+\./)) {
                    return <div key={i} className="message-list-item">{processInlineMarkdown(line)}</div>;
                  }
                  
                  // Handle bullet points
                  if (line.match(/^[-•]\s/)) {
                    return <div key={i} className="message-list-item">{processInlineMarkdown(line)}</div>;
                  }
                  
                  // Process regular line with inline markdown
                  const processedLine = processInlineMarkdown(line);
                  return (
                    <React.Fragment key={i}>
                      {processedLine}
                      {i < message.content.split('\n').length - 1 && <br />}
                    </React.Fragment>
                  );
                })}
              </div>
              {message.aiInsights && message.aiInsights.length > 0 && (
                <div className="ai-insights-preview">
                  <div className="insights-header">✨ AI Insights:</div>
                  {message.aiInsights.slice(0, 3).map((insight, idx) => (
                    <div key={idx} className="insight-preview-item">
                      <span className={`importance-badge ${insight.importance || 'medium'}`}>
                        {insight.importance === 'high' ? '🔴' : insight.importance === 'low' ? '🟢' : '🟡'}
                      </span>
                      <strong>{insight.title || 'Insight'}</strong>
                    </div>
                  ))}
                  {message.aiInsights.length > 3 && (
                    <div className="insights-more">+ {message.aiInsights.length - 3} more insights in analysis view</div>
                  )}
                </div>
              )}
              {message.error && (
                <div className="message-error">
                  ⚠️ Please check your request and try again
                </div>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="message assistant">
            <div className="message-avatar">🤖</div>
            <div className="message-content">
              <div className="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="chat-input-container">
        <textarea
          className="chat-input"
          placeholder="Ask me to analyze your data..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyPress={handleKeyPress}
          rows={2}
          disabled={loading}
        />
        <button
          className="send-btn"
          onClick={handleSend}
          disabled={!input.trim() || loading}
        >
          {loading ? '⏳' : '📤'}
        </button>
      </div>

      <div className="chat-suggestions">
        <div className="suggestions-label">Quick suggestions:</div>
        <div className="suggestions-list">
          {[
            'Show negative topics',
            'Compare themes',
            'Last 7 days analysis',
            'Generate insights'
          ].map((suggestion, index) => (
            <button
              key={index}
              className="suggestion-btn"
              onClick={() => {
                setInput(suggestion);
                setTimeout(() => handleSend(), 100);
              }}
              disabled={loading}
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default AIChat;
