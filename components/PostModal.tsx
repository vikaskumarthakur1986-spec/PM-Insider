
import React, { useState, useEffect } from 'react';
import { NewsItem, TrendItem, LinkedInPostDraft } from '../types';
import { generateLinkedInPost } from '../services/geminiService';
import { LinkedInIcon, RefreshIcon, ExternalLinkIcon } from './Icons';

interface PostModalProps {
  item: NewsItem | TrendItem | null;
  onClose: () => void;
}

const LINKEDIN_BLUE = "#0a66c2";

const PostModal: React.FC<PostModalProps> = ({ item, onClose }) => {
  const [loading, setLoading] = useState(false);
  const [draft, setDraft] = useState<LinkedInPostDraft | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (item) {
      handleGenerate();
    }
  }, [item]);

  const handleGenerate = async () => {
    if (!item) return;
    setLoading(true);
    try {
      const title = (item as NewsItem).title || (item as TrendItem).theme;
      const summary = (item as NewsItem).summary || (item as TrendItem).analysis;
      const initialDraft = item.linkedInPostText;
      
      const result = await generateLinkedInPost(
        title, 
        summary, 
        initialDraft, 
        "Associate Director at a consulting firm"
      );
      setDraft(result);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    if (draft) {
      const fullContent = `${draft.content}\n\n${draft.hashtags.join(' ')}`;
      navigator.clipboard.writeText(fullContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!item) return null;

  const isNews = (item as NewsItem).url !== undefined;
  const title = (item as NewsItem).title || (item as TrendItem).theme;
  const source = (item as NewsItem).source || "Strategic Market Trend";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <div className="flex items-center space-x-3 text-slate-800">
            <LinkedInIcon color={LINKEDIN_BLUE} className="w-6 h-6" />
            <h2 className="text-xl font-bold">LinkedIn Post Generator</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-2xl">&times;</button>
        </div>

        <div className="p-6 overflow-y-auto">
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20 space-y-4">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
              <p className="text-slate-500 font-medium">Curating executive insights...</p>
            </div>
          ) : draft ? (
            <div className="space-y-6">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="flex justify-between items-start mb-2">
                   <h3 className="text-xs font-black text-slate-400 uppercase tracking-widest">Original Reference</h3>
                   {isNews && (item as NewsItem).url && (
                     <a 
                      href={(item as NewsItem).url} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="flex items-center space-x-1 text-blue-600 hover:text-blue-800 text-[10px] font-bold"
                    >
                      <ExternalLinkIcon className="w-3 h-3" />
                      <span>Open Original Article</span>
                    </a>
                   )}
                </div>
                <p className="text-sm font-bold text-slate-800 mb-1">{title}</p>
                <p className="text-xs text-slate-500 italic">Context: {source}</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Headline Suggestions</label>
                <div className="grid grid-cols-1 gap-2">
                  {draft.headlines.map((h, i) => (
                    <div key={i} className="text-sm p-3 bg-blue-50 border border-blue-100 rounded-lg text-blue-800 font-medium italic">
                      "{h}"
                    </div>
                  ))}
                </div>
              </div>
              
              <div>
                <div className="flex justify-between items-end mb-2">
                  <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider">Post Body</label>
                  <span className="text-[10px] text-slate-400 italic">No emojis used as requested</span>
                </div>
                <textarea 
                  value={draft.content}
                  onChange={(e) => setDraft({ ...draft, content: e.target.value })}
                  className="w-full h-64 p-4 bg-slate-50 border border-slate-200 rounded-xl text-slate-800 text-sm leading-relaxed focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none resize-none font-mono mb-4"
                />
                
                <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">Recommended Hashtags</label>
                <div className="flex flex-wrap gap-2">
                  {draft.hashtags.map((tag, i) => (
                    <span key={i} className="px-3 py-1 bg-slate-100 text-slate-600 rounded-full text-xs font-bold border border-slate-200">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="text-center py-10 text-slate-500">Failed to generate content. Please try again.</p>
          )}
        </div>

        <div className="p-6 bg-slate-50 border-t border-slate-100 flex justify-between items-center">
          <button 
            onClick={handleGenerate}
            disabled={loading}
            className="flex items-center space-x-2 text-slate-600 hover:text-slate-900 font-semibold text-sm px-4 py-2"
          >
            <RefreshIcon className={loading ? "animate-spin" : ""} />
            <span>Regenerate</span>
          </button>
          
          <div className="flex space-x-3">
             <button 
              onClick={copyToClipboard}
              disabled={loading || !draft}
              className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${
                copied ? 'bg-green-600 text-white' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-200'
              }`}
            >
              {copied ? 'Copied!' : 'Copy Post & Hashtags'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PostModal;
