
import React from 'react';
import { NewsItem } from '../types';
import { LinkedInIcon, ExternalLinkIcon } from './Icons';

interface NewsCardProps {
  news: NewsItem;
  onGeneratePost: (news: NewsItem) => void;
}

const NewsCard: React.FC<NewsCardProps> = ({ news, onGeneratePost }) => {
  const priorityColors = {
    High: 'bg-red-50 text-red-700 border-red-100',
    Medium: 'bg-orange-50 text-orange-700 border-orange-100',
    Low: 'bg-slate-50 text-slate-700 border-slate-100'
  };

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6 hover:shadow-md transition-shadow duration-200 flex flex-col h-full group">
      <div className="flex justify-between items-start mb-4">
        <div className="flex gap-2">
          <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border ${priorityColors[news.priority]}`}>
            {news.priority}
          </span>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
            {news.geography}
          </span>
        </div>
        <span className="text-[10px] text-slate-400 font-bold">{news.date}</span>
      </div>
      
      <h3 className="text-base font-bold text-slate-900 mb-2 leading-snug line-clamp-2 min-h-[3rem]">
        {news.title}
      </h3>
      
      <div className="mb-4">
        <span className="text-[9px] font-black text-slate-400 uppercase tracking-widest block mb-1">Impact Summary</span>
        <p className="text-xs text-slate-600 line-clamp-4 leading-relaxed italic">
          {news.summary}
        </p>
      </div>

      <div className="mt-auto space-y-3 pt-4 border-t border-slate-100">
        <div className="flex flex-wrap gap-1">
          {news.stakeholders.slice(0, 3).map((s, i) => (
            <span key={i} className="text-[9px] bg-slate-50 text-slate-500 px-1.5 py-0.5 rounded border border-slate-100">
              {s}
            </span>
          ))}
        </div>

        <div className="flex flex-col space-y-2">
          <div className="flex items-center space-x-2 text-[10px] font-bold text-slate-500 uppercase tracking-tight">
            <span>Source:</span>
            <span className="text-slate-800 truncate">{news.source}</span>
          </div>
          
          <div className="flex items-center gap-2">
            <a 
              href={news.url} 
              target="_blank" 
              rel="noopener noreferrer"
              className="flex-1 flex items-center justify-center space-x-2 bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-slate-200 transition-colors border border-slate-200"
            >
              <ExternalLinkIcon className="w-3 h-3" />
              <span>View Source</span>
            </a>
            <button
              onClick={() => onGeneratePost(news)}
              className="flex-1 flex items-center justify-center space-x-2 bg-slate-900 text-white px-3 py-1.5 rounded-lg text-[10px] font-bold hover:bg-slate-800 transition-colors shadow-sm"
            >
              <LinkedInIcon className="w-3 h-3" />
              <span>Draft Post</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default NewsCard;
