import { useState, useRef, useEffect } from 'react';
import { MdSend } from 'react-icons/md';

export default function ChatPanel({ messages, onSendMessage, currentSocketId }) {
  const [input, setInput] = useState('');
  const chatContainerRef = useRef(null);
  const isUserScrolledUp = useRef(false);

  // Measure the difference between full scroll height and viewport
  const handleScroll = (e) => {
    const { scrollTop, scrollHeight, clientHeight } = e.target;
    // We allow a 50px buffer to count as "at bottom"
    const atBottom = scrollHeight - scrollTop - clientHeight <= 50;
    isUserScrolledUp.current = !atBottom;
  };

  useEffect(() => {
    if (!messages.length) return;
    
    const lastMessage = messages[messages.length - 1];
    const isOurMessage = lastMessage.socketId === currentSocketId;
    
    // Auto-scroll if it's our own message being sent, 
    // OR if we are currently reading at the bottom of the chat container
    if (isOurMessage || !isUserScrolledUp.current) {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTo({
                top: chatContainerRef.current.scrollHeight,
                behavior: 'smooth'
            });
        }
    }
  }, [messages, currentSocketId]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!input.trim()) return;
    onSendMessage(input);
    setInput('');
  };

  return (
    <div className="chat-sidebar">
      <div className="chat-header">
        Party Chat
      </div>
      
      <div 
        className="chat-messages" 
        ref={chatContainerRef}
        onScroll={handleScroll}
      >
        {messages.map((msg, i) => {
          if (msg.system) {
            return (
              <div key={msg.id || i} style={{ textAlign: 'center', fontSize: '0.8rem', color: '#888', margin: '10px 0' }}>
                {msg.content}
              </div>
            );
          }
          
          const isSelf = msg.socketId === currentSocketId;
          return (
            <div key={msg.timestamp || i} className={`message ${isSelf ? 'self' : ''}`}>
              {!isSelf && <div className="message-sender">{msg.nickname}</div>}
              <div>{msg.content}</div>
            </div>
          );
        })}
      </div>

      <form className="chat-input" onSubmit={handleSubmit}>
        <input 
          type="text" 
          placeholder="Say something..." 
          value={input}
          onChange={e => setInput(e.target.value)}
        />
        <button type="submit">
          <MdSend size={18} />
        </button>
      </form>
    </div>
  );
}
