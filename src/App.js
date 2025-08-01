import React, { useState, useRef } from 'react';
import './App.css';
import ftiLogo from './assets/fti-logo.svg';
import profilePic from './assets/profile-pic.svg';
import noChat from './assets/no-chat.svg';
import clear from './assets/clear.svg';
import copy from './assets/copy.svg';
import volume from './assets/volume.svg';
import tick from './assets/tick.svg';
import stop from './assets/stop.svg';
import file from './assets/document.svg';
import download from './assets/download.svg';
import * as api from "./apis/api.service";

function App() {
  const [msgList, setMsgList] = useState([]);
  const [followUpQuestionsList, setFollowUpQuestionsList] = useState([]);
  const [input, setInput] = useState("");
  const chatRef = useRef(null);
  const [isTyping, setIsTyping] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [copiedMsgId, setCopiedMsgId] = useState(null);
  const [showJumpBtn, setShowJumpBtn] = useState(false);
  const [showAllFollowUps, setShowAllFollowUps] = useState(false);
  const [sessionId, setSessionId] = useState(null);
  const user = {
    name: "John Doe",
    email: "john.doe@gmail.com"
  };
  const noOfFollowUpQuestions = 2;

  // Always stop any ongoing speech immediately on refresh
  React.useEffect(() => {
    window.speechSynthesis.cancel();
  }, []);

  // Auto-scroll to bottom on new messages / typing
  React.useEffect(() => {
    if (chatRef.current) {
      chatRef.current.scrollTop = chatRef.current.scrollHeight;
    }
  }, [msgList, isTyping]);

  // Track scroll position to show/hide jump button
  React.useEffect(() => {
    const chatDiv = chatRef.current;
    if (!chatDiv) return;
    const handleScroll = () => {
      const chatDiv = chatRef.current;
      if (!chatDiv) return;
      const scrollable = chatDiv.scrollHeight > chatDiv.clientHeight;
      setShowJumpBtn((!(scrollable && chatDiv.scrollTop > 1)) && chatDiv.scrollTop !== 0);
    };
    chatDiv.addEventListener('scroll', handleScroll); 
    handleScroll();
    return () => chatDiv.removeEventListener('scroll', handleScroll);
  }, [msgList, isTyping]);

  // Fetch chat history only once on initial mount
  // React.useEffect(() => {
  //   api
  //     .history()
  //     .then((resp) => {
  //       // resp.data = [
  //       //   {
  //       //     content: "Hi",
  //       //     role: "user",
  //       //   },
  //       //   {
  //       //     content: "Hello, how can I assist you today?",
  //       //     role: "assistant",
  //       //   }
  //       // ]
  //       setMsgList(resp.data.map((msg, index) => ({
  //         id: index + 1,
  //         content: msg.content,
  //         role: msg.role === "user" ? "user" : "assistant",
  //         time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  //       })));
  //     })
  //     .catch((_error) => {
  //       console.error("Error fetching chat history:", _error);
  //     });
  // }, []);

  const clearChat = () => {
    window.speechSynthesis.cancel();
    setSpeakingMessageId(null);
    setMsgList([]);
    setInput("");
    setFollowUpQuestionsList([]);
    setIsTyping(false);
    setSessionId(null)
    // api
    //   .clear()
    //   .then((resp) => {
    //     if(resp.data.message) {
    //       setMsgList([]);
    //       setInput("");
    //       setIsTyping(false);
    //     }
    //   })
    //   .catch((_error) => {
    //     console.error("Error clearing chat history:", _error);
    //   });
  };

  const downloadAsTextFile = (filename, text) => {
    const element = document.createElement("a");
    const file = new Blob([text], { type: "text/plain" });
    element.href = URL.createObjectURL(file);
    element.download = filename;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const copyToClipboard = (text) => {
    if (navigator && navigator.clipboard) {
      navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }
  }

  const followUp = (question) => {
    if (!question.trim()) return;
    setFollowUpQuestionsList([]);
    handleSend(question);
  }

  const handleSend = (overrideInput) => {
    const message = overrideInput || input;
    if (!message.trim()) return;
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const userMsg = {
      id: msgList.length + 1,
      content: message,
      role: "user",
      time,
    };
    let newMsgList = [...msgList, userMsg];
    setMsgList(newMsgList);
    setFollowUpQuestionsList([]);
    setInput("");
    setIsTyping(true);
    // const history = msgList.map(({ id, time, ...rest }) => rest); 
    const payload = { message: message };
    if (sessionId != null) {
      payload['session_id'] = sessionId;
    }
    api
      .send(payload)
      .then((resp) => {
        setSessionId(resp?.data?.session_id || null)
        setMsgList((prev) => {
          const fullReply = resp.data.reply || "Sorry, something went wrong. Please try again.";

          // Split the reply on "**Follow up questions**" to separate main content from questions
          const [mainContent, followUpSection] = fullReply.split("**Follow up questions");
          
          const [messagePart, citationPartRaw = ""] = mainContent.split(/\*\*Citations\*\*:?|\*\*Citations:?\*\*/);
          console.log("citationPartRaw:", citationPartRaw);

          const citations = citationPartRaw
            .split('\n')
            .map(line => line.trim())
            .filter(Boolean)
            .map(line => {
              const match = line.match(/^\[(\d+)\]\.\s*(.+)$/);
              return match ? { number: match[1], text: match[2] } : null;
            })
            .filter(Boolean);

          // Extract questions using regex (matches numbered list items)
          const followUpQuestions = followUpSection ? followUpSection.match(/(?<=\d\.\s)(.*?)(?=\s*\n|$)/g) : [];

          console.log(messagePart, citations, followUpQuestions);

          setFollowUpQuestionsList(followUpQuestions);
          return [
            ...prev,
            {
              id: prev.length + 1,
              content: messagePart.trim(),
              role: "assistant",
              time: new Date().toLocaleTimeString([], {hour: "2-digit", minute: "2-digit", second: "2-digit",}),
              citations: citations || [],
            },
          ];
        });
        setIsTyping(false);
      })
      .catch((_error) => {
        setMsgList((prev) => [
          ...prev,
          {
            id: prev.length + 1,
            content: "Sorry, something went wrong. Please try again.",
            role: "assistant",
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          }
        ]);
        setFollowUpQuestionsList([]);
        setIsTyping(false);
      });
  };

  const readAloud = (text, id) => {
    // Remove markdown syntax for clean speech
    const plainText = text
      .replace(/#+\s?/g, '') // Remove headings like ###
      .replace(/\*\*([^*]+)\*\*/g, '$1') // Remove bold
      .replace(/---/g, '') // Remove horizontal rules
      .replace(/`([^`]+)`/g, '$1') // Remove inline code
      .replace(/\[(.*?)\]\((.*?)\)/g, '$1') // Remove markdown links
      .replace(/\*/g, '') // Remove stray asterisks
      .replace(/_/g, '') // Remove underscores
      .replace(/\n/g, ' ') // Replace newlines with space
      .trim();

    const synth = window.speechSynthesis;
    setSpeakingMessageId(null);
    synth.cancel();
    setTimeout(() => {setSpeakingMessageId(id)}, 50); 
    const speak = () => {
      const voices = synth.getVoices();
      const utterance = new SpeechSynthesisUtterance(plainText);
      utterance.voice = voices[4] || voices[0];
      utterance.rate = 1;
      utterance.pitch = 1;
      utterance.volume = 1;
      utterance.lang = 'en-US';
      utterance.onend = () => setSpeakingMessageId(null);
      utterance.onerror = () => setSpeakingMessageId(null);
      synth.speak(utterance);
    };
    if (synth.getVoices().length > 0) {
      speak();
    } else {
      synth.onvoiceschanged = () => {
        speak();
      };
    }
  };

  const formatText = (text) => {
    return text.split('\n').map((line, idx) => {
      const trimmed = line.trim();

      if (trimmed === '') return <br key={idx} />;
      if (trimmed === '---') return <hr key={idx} style={{ borderColor: '#c9c9c9' }} />;

      const headingMatch = trimmed.match(/^(#{1,6})\s*(.*)$/);
      if (headingMatch) {
        const HeadingTag = `h${headingMatch[1].length}`;
        return (
          <HeadingTag key={idx}>
            <span className='font-semibold'>{headingMatch[2]}</span>
          </HeadingTag>
        );
      }

      // Helper: Format inner parts (bold + citations)
      const formatInline = (part) => {
        return part
          .split(/(\[\d+\])/g) // split citations like [1], [2]
          .map((subPart, j) => {
            const match = subPart.match(/^\[(\d+)\]$/);
            if (match) {
              return (
                <span key={`ref-${j}`} className="citation-number me-[2px]">
                  {match[1]}
                </span>
              );
            }
            return <span key={`text-${j}`}>{subPart}</span>;
          });
      };


      // Split by bold **text** and apply inline formatting (including citations)
      return (
        <span key={idx}>
          {line.split(/(\*\*[^*]+\*\*)/g).map((part, i) => {
            if (part.startsWith('**') && part.endsWith('**')) {
              return (
                <strong key={i}>
                  {formatInline(part.slice(2, -2))}
                </strong>
              );
            }
            return formatInline(part);
          })}
          <br />
        </span>
      );
    });
  };


  return (
    <div className="App p-4">
      <div className="card py-5 px-5 rounded-[15px] h-full bg-white shadow-sm">
        <div className='header pb-5'>
          <img src={ftiLogo} alt="FTI Logo" className='ms-1'/>
          <div className='flex justify-between items-center gap-x-12'>
            <div className="flex items-center gap-6">
              {msgList.length > 0 && (
                <>
                  <button
                    type="button"
                    aria-label="Export chat"
                    className="submit-btn shadow-md gap-[8px]"
                    // onClick={() => {
                    //   const chatText = msgList.map(m => `[${m.time}] ${m.role === 'user' ? 'You' : 'Assistant'}: ${m.content.replace(/\n/g, ' ')}`).join('\n\n');
                    //   const filename = `fti-chat-export-${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.txt`;
                    //   downloadAsTextFile(filename, chatText);
                    // }}
                    onClick={() => {
                      const chatText = msgList.map(m => {
                        let base = `[${m.time}] ${m.role === 'user' ? 'You' : 'Assistant'}: ${m.content.replace(/\n/g, ' ')}`;
                        // Add citations if they exist
                        if (m.role === 'assistant' && m.citations?.length) {
                          const citationText = m.citations.map(c => `[${c.number}] ${c.text}`).join('\n');
                          base += `\nCitations:\n${citationText}`;
                        }
                        return base;
                      }).join('\n\n');
                      const filename = `fti-chat-export-${new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')}.txt`;
                      downloadAsTextFile(filename, chatText);
                    }}
                  >
                    <img src={download} alt="Download" className='w-[1.3em]' style={{filter: 'brightness(0) invert(1)'}}></img>
                    <span className='text-[14px] mt-[1px]'>Export Chat</span>
                  </button>
                  <button type="button" aria-label="Clear chat" className="submit-btn shadow-md gap-[8px] export-chat-btn" onClick={clearChat}>
                    <img src={clear} alt="Clear Chat" className='w-[16px]'/>
                    <span className='text-[14px] font-[500] mt-[1px]'>Clear Chat</span>
                  </button>
                </>
              )}
            </div>

            <div className='flex gap-x-3'>
              <div className='grid text-[#373A36] text-right'>
                <span className="text-[14px] mt-2 font-semibold">{user.name}</span>
                <span className="text-[13px] mb-2">{user.email}</span>
              </div>
              <img src={profilePic} alt="Profile" className='mt-[2px]'/>
            </div>
          </div>
        </div>
        <div style={{position:'relative'}}>
          <div ref={chatRef} className='h-[calc(100vh-200px)] overflow-y-auto py-5 flex flex-col-reverse gap-6'>
            {msgList.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-[#7C878E] select-none">
                <img src={noChat} alt="Bot Icon" className="w-[235px] mb-5" />
                <span className="font-semibold text-lg">Hello, {user.name.split(" ")[0]}</span>
                <span className="text-sm mt-1">How can I help you today?</span>
              </div>
            )}
            {isTyping && (
              <div className='flex items-start gap-3'>
                <div className="bot-profile-pic shadow-md">
                  <span className="material-icons text-[19px] text-white">smart_toy</span>
                </div>
                <div className='message bg-[#D0D3D466] shadow-md'>
                  <span className='flex gap-1 items-center h-[20px]'>
                    <span className="dot-typing rounded-full" style={{ animationDelay: '0ms' }}></span>
                    <span className="dot-typing rounded-full" style={{ animationDelay: '150ms' }}></span>
                    <span className="dot-typing rounded-full" style={{ animationDelay: '300ms' }}></span>
                  </span>
                </div>
              </div>
            )}

            {followUpQuestionsList && followUpQuestionsList.length > 0 && (
              <div className='flex items-start justify-end'>
                <div className='flex flex-col border border-[#373A36BF] rounded-xl shadow-md overflow-hidden w-fit max-w-[60%]'>
                  {(showAllFollowUps ? followUpQuestionsList : followUpQuestionsList.slice(0, noOfFollowUpQuestions)).map((question, index, arr) => (
                    <div
                      key={index}
                      onClick={() => followUp(question)}
                      tabIndex={0}
                      role="button"
                      onKeyDown={(e) => e.key === 'Enter' && followUp(question)}
                      className={`flex items-start follow-up-question
                        ${index === 0 ? 'rounded-t-xl' : ''} 
                        ${index === arr.length - 1 && !showAllFollowUps && arr.length < noOfFollowUpQuestions ? 'rounded-b-xl' : ''}
                        ${index !== (showAllFollowUps ? followUpQuestionsList.length : noOfFollowUpQuestions) - 1 ? 'border-b border-[#373A36BF]' : ''}
                      `}
                    >
                      <span className="material-icons-outlined text-[17px] mr-2 mt-[1px]">north_west</span>
                      <span>{question}</span>
                    </div>
                  ))}

                  {followUpQuestionsList.length > noOfFollowUpQuestions && (
                    <div
                      onClick={() => setShowAllFollowUps(prev => !prev)}
                      tabIndex={0}
                      role="button"
                      onKeyDown={(e) => e.key === 'Enter' && setShowAllFollowUps(prev => !prev)}
                      className={`place-content-center bg-[#373A36] text-white border-t border-[#373A36BF] flex items-center gap-1 px-4 py-[10px] text-sm font-medium rounded-b-xl cursor-pointer`}
                    >
                      <span className="material-icons-outlined text-[18px]">
                        {showAllFollowUps ? "expand_less" : "expand_more"}
                      </span>
                      <span>
                        {showAllFollowUps ? "Show less" : "Show more"}
                      </span>
                    </div>
                  )}
                </div>
                <img src={profilePic} alt="Profile" className='w-[38px] h-[38px] ml-3 rounded-full shadow-sm' />
              </div>
            )}

            {[...msgList].reverse().map((msg) => (
              <div key={msg.id}>
                {msg.role === "assistant" && 
                  <div className='flex items-start gap-3'>
                    <div className="bot-profile-pic shadow-md">
                      <span className="material-icons text-[19px] text-white">smart_toy</span>
                    </div>
                    <div className='max-w-[60%]'>
                      <div className='message bg-[#D0D3D466] shadow-md relative flex flex-col pt-2 pr-3 pb-2 pl-4'>
                        {formatText(msg.content)}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-2">
                            {msg.citations.map((citation, index) => (
                              <div key={index} className="citation">
                                <div className='h-full content-center' style={{borderRight: '1px solid #D0D3D480'}}>
                                  <img src={file} alt="file" className='px-[6px]'></img>
                                </div>
                                <div className='pl-[9px] pr-[15px] whitespace-nowrap'>
                                  <span className="citation-number me-[6px]">{citation.number}</span>
                                  <span className='font-[500]'>{citation.text}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className='flex items-center justify-between mt-[7px] px-[2px]'>
                          <div className='flex gap-[8px]'>
                              {copiedMsgId === msg.id ? (
                                <img src={tick} alt="Tick" className='w-[1.1em] cursor-default' />
                              ) : (
                                <img src={copy} alt="Copy" className='w-[1.1em] cursor-pointer' 
                                  onClick={() => {
                                    copyToClipboard(msg.content);
                                    setCopiedMsgId(msg.id);
                                    setTimeout(() => setCopiedMsgId(null), 1000);
                                  }}
                                />
                              )}
                              {speakingMessageId === msg.id ? (
                                <img src={stop} alt="Stop" className='w-[1.2em] cursor-pointer ms-[2px]' onClick={() => {
                                    window.speechSynthesis.cancel();
                                    setSpeakingMessageId(null);
                                  }}/>
                              ) : (
                                <img src={volume} alt="Read Aloud" className='w-[1.2em] cursor-pointer ms-[2px]'
                                  onClick={() => {
                                    readAloud(msg.content, msg.id);
                                  }}
                                />
                              )}
                              <img src={download} alt="Download" className='w-[1.25em] cursor-pointer'
                                  onClick={() => {
                                      const citationText = msg.citations?.length
                                        ? '\n\nCitations:\n' + msg.citations.map(c => `[${c.number}] ${c.text}`).join('\n')
                                        : '';
                                      const fullText = msg.content + citationText;
                                      downloadAsTextFile(`fti-message-${msg.id}.txt`, fullText);
                                    }}
                                />
                          </div>
                          <span className='text-[11px] text-[#425563] block text-end mx-[2px]'>{msg.time.slice(0, 5) + ' ' + msg.time.slice(-2)}</span>
                      </div>
                    </div>
                  </div>
                }
                {msg.role === "user" && 
                  <div className='flex items-start gap-3 justify-end'>
                    <div className='justify-items-end max-w-[60%]'>
                      <div className='message bg-[#373A36] text-white shadow-md'>
                        {msg.content}
                      </div>
                      <span className='text-[11px] text-[#425563] block text-end mt-[7px] mx-[2px]'>{msg.time.slice(0, 5) + ' ' + msg.time.slice(-2)}</span>
                    </div>
                    <img src={profilePic} alt="Profile" className='w-[38px] h-[38px]' />
                  </div>
                }
              </div>
            ))}
            {showJumpBtn && (
              <button
                type="button"
                className="jump-to-bottom-btn"
                aria-label="Jump to Bottom"
                onClick={() => {
                  if (chatRef.current) {
                    chatRef.current.scrollTo({ top: 0, behavior: 'smooth' });
                  }
                }}
              >
                <span className="material-icons-outlined text-[20px]">south</span>
              </button>
            )}
          </div>
        </div>
        <div className='flex items-center gap-3'>
          <input
            type="text"
            placeholder="Ask anything..."
            className="message-input p-3 shadow-md"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleSend(); }}
          />
          <button type="button" aria-label="Send message" className="send-msg-btn shadow-md" onClick={() => {handleSend();}}>
              <span className="material-icons text-[19px] text-white">send</span>
          </button>
        </div>
      </div>
    </div>
  );
}
export default App;