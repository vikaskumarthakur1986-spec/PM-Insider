
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AssetClass, NewsItem, TimeFilter, DateRange, User, TrendItem } from './types';
import { fetchMarketNews, generateTopTrends } from './services/geminiService';
import NewsCard from './components/NewsCard';
import PostModal from './components/PostModal';
import AuthModal from './components/AuthModal';
import { RefreshIcon, ExcelIcon, PdfIcon, LogoutIcon, UserIcon, SettingsIcon, LinkedInIcon } from './components/Icons';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';

const ASSET_CLASSES = [
  AssetClass.PRIVATE_EQUITY,
  AssetClass.PRIVATE_CREDIT,
  AssetClass.REAL_ESTATE,
  AssetClass.INFRASTRUCTURE,
  AssetClass.ESG,
  AssetClass.VENTURE_CAPITAL,
  AssetClass.M_AND_A,
  AssetClass.ALL_PM_NEWS
];

const LINKEDIN_BLUE = "#0a66c2";

const formatDateForExcel = (dateStr: string) => {
  try {
    const date = new Date(dateStr);
    const day = String(date.getDate()).padStart(2, '0');
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    return `${day}-${month}-${year}`;
  } catch (e) {
    return dateStr;
  }
};

const formatBullets = (items: string[]) => {
  if (!items || items.length === 0) return '';
  return items.map(item => `• ${item}`).join('\n');
};

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<AssetClass>(AssetClass.PRIVATE_EQUITY);
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('1W');
  const [customRange, setCustomRange] = useState<DateRange>({
    start: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    end: new Date().toISOString().split('T')[0]
  });
  
  const [newsCache, setNewsCache] = useState<Partial<Record<AssetClass, NewsItem[]>>>({});
  const [trends, setTrends] = useState<TrendItem[]>([]);
  const [isGeneratingTrends, setIsGeneratingTrends] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState<Date | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingCategory, setLoadingCategory] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedItemForPost, setSelectedItemForPost] = useState<NewsItem | TrendItem | null>(null);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const savedUser = localStorage.getItem('pm_insider_user') || sessionStorage.getItem('pm_insider_user');
    if (savedUser) setUser(JSON.parse(savedUser));

    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    setTrends([]);
  }, [timeFilter]);

  const handleLogout = () => {
    localStorage.removeItem('pm_insider_user');
    sessionStorage.removeItem('pm_insider_user');
    setUser(null);
  };

  const handleSingleRefresh = async (category: AssetClass) => {
    if (!user || category === AssetClass.ALL_PM_NEWS) return;
    setLoading(true);
    setLoadingCategory(category);
    setError(null);
    try {
      const currentRange = timeFilter === 'CUSTOM' ? customRange : undefined;
      const data = await fetchMarketNews(category, timeFilter, currentRange);
      setNewsCache(prev => ({ ...prev, [category]: data.news }));
      setLastRefreshed(new Date());
    } catch (err: any) {
      console.error(err);
      setError(`Discovery failed for ${category}. ${err?.message?.includes('429') ? 'Rate limit exceeded. Please wait a moment.' : ''}`);
    } finally {
      setLoading(false);
      setLoadingCategory(null);
    }
  };

  /**
   * Refreshes all categories sequentially to respect API rate limits.
   */
  const handleRefreshAll = async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    setTrends([]);
    const classesToFetch = ASSET_CLASSES.filter(ac => ac !== AssetClass.ALL_PM_NEWS);
    
    try {
      const currentRange = timeFilter === 'CUSTOM' ? customRange : undefined;
      const newCache: Partial<Record<AssetClass, NewsItem[]>> = { ...newsCache };
      
      for (const ac of classesToFetch) {
        setLoadingCategory(ac);
        try {
          const result = await fetchMarketNews(ac, timeFilter, currentRange);
          newCache[ac] = result.news;
          // Update cache incrementally so UI reflects progress
          setNewsCache({ ...newCache });
          // Optional: Add a small delay between requests to be extra safe with rate limits
          await new Promise(resolve => setTimeout(resolve, 500));
        } catch (acErr) {
          console.error(`Error fetching ${ac}:`, acErr);
          // Continue with other categories even if one fails
        }
      }
      
      setLastRefreshed(new Date());
    } catch (err: any) {
      console.error(err);
      setError("Global refresh failed. Please check your API quota or network.");
    } finally {
      setLoading(false);
      setLoadingCategory(null);
    }
  };

  const currentNews = useMemo(() => {
    if (activeTab === AssetClass.ALL_PM_NEWS) {
      const allItems = Object.values(newsCache).flat().filter((item): item is NewsItem => !!item);
      const seenTitles = new Set<string>();
      return allItems.filter(item => {
        const duplicate = seenTitles.has(item.title);
        seenTitles.add(item.title);
        return !duplicate;
      });
    }
    return newsCache[activeTab] || [];
  }, [newsCache, activeTab]);

  const handleGenerateTrends = async () => {
    if (currentNews.length === 0) return;
    setIsGeneratingTrends(true);
    setError(null);
    try {
      const generatedTrends = await generateTopTrends(currentNews);
      setTrends(generatedTrends);
    } catch (err: any) {
      console.error(err);
      setError("Trend generation failed. " + (err?.message?.includes('429') ? 'Rate limit hit.' : ''));
    } finally {
      setIsGeneratingTrends(false);
    }
  };

  const exportToExcel = () => {
    if (currentNews.length === 0) return;
    const exportData = currentNews.map((item, index) => ({
      'S. No.': index + 1,
      'Date': formatDateForExcel(item.date),
      'Headline': item.title,
      'Summary': item.summary,
      'Full Text of the News': item.fullText,
      'Priority': item.priority,
      'Geography': item.geography,
      'Domain': item.domain,
      'Asset Class': item.category,
      'Sub-Topic': item.subTopic,
      'Implications / Impact on clients, market': formatBullets(item.implications),
      'Key Stakeholders': formatBullets(item.stakeholders),
      'Key Data Points': formatBullets(item.dataPoints),
      'Action Status': item.actionStatus,
      'Content Type': item.contentType,
      'Source': item.source,
      'Link': item.url,
      'LinkedIn Post Text': item.linkedInPostText
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    const wscols = [
      { wch: 8 }, { wch: 15 }, { wch: 45 }, { wch: 65 }, { wch: 80 }, { wch: 12 }, { wch: 20 },
      { wch: 15 }, { wch: 20 }, { wch: 20 }, { wch: 70 }, { wch: 50 }, { wch: 50 },
      { wch: 20 }, { wch: 18 }, { wch: 25 }, { wch: 40 }, { wch: 70 }
    ];
    worksheet['!cols'] = wscols;

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Market Intel");
    XLSX.writeFile(workbook, `PM_Intelligence_${activeTab.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.xlsx`);
    setShowExportMenu(false);
  };

  const exportTrendsToExcel = () => {
    if (trends.length === 0) return;
    const exportData = trends.map((t, i) => ({
      'No.': i + 1,
      'Trend / Theme': t.theme,
      'Strategic Analysis': t.analysis
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    worksheet['!cols'] = [{ wch: 5 }, { wch: 40 }, { wch: 100 }];
    
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Top Trends");
    XLSX.writeFile(workbook, `PM_Trends_${timeFilter}_${new Date().toISOString().split('T')[0]}.xlsx`);
    setShowExportMenu(false);
  };

  const exportToPDF = () => {
    if (currentNews.length === 0) return;
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setFontSize(22);
    doc.setTextColor(30, 41, 59);
    doc.text(`Strategic Briefing: ${activeTab}`, 20, 20);
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(`Consultant: ${user?.name} | Horizon: ${timeFilter}`, 20, 28);
    
    let yPos = 40;
    currentNews.forEach((item, index) => {
      if (yPos > 250) { doc.addPage(); yPos = 20; }
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      const splitTitle = doc.splitTextToSize(`${index + 1}. ${item.title}`, pageWidth - 40);
      doc.text(splitTitle, 20, yPos);
      yPos += (splitTitle.length * 6);
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(`${formatDateForExcel(item.date)} | ${item.priority} Priority | ${item.source}`, 20, yPos);
      yPos += 5;
      const splitSummary = doc.splitTextToSize(item.summary, pageWidth - 40);
      doc.text(splitSummary, 20, yPos);
      yPos += (splitSummary.length * 5) + 10;
    });
    doc.save(`PM_Executive_Summary_${activeTab.replace(/\s+/g, '_')}.pdf`);
    setShowExportMenu(false);
  };

  if (!user) return <AuthModal onLogin={setUser} />;

  return (
    <div className="h-screen flex bg-slate-50 overflow-hidden">
      {/* FIXED SIDEBAR NAVIGATION */}
      <aside className="fixed inset-y-0 left-0 w-64 bg-[#0f172a] text-white shrink-0 no-print flex flex-col z-50 border-r border-slate-800">
        <div className="p-8 border-b border-slate-800">
          <h1 className="serif text-2xl font-bold tracking-tight text-blue-400">PM Insider</h1>
          <p className="text-[10px] text-slate-500 font-bold uppercase tracking-[0.2em] mt-1">Institutional Intelligence</p>
        </div>
        
        <div className="flex-grow overflow-hidden py-6 px-4 flex flex-col">
          <section className="mb-8 flex-shrink-0">
            <nav className="space-y-1">
              {ASSET_CLASSES.map((ac) => (
                <button
                  key={ac}
                  onClick={() => setActiveTab(ac)}
                  className={`w-full text-left px-4 py-3 rounded-xl text-sm font-medium transition-all flex items-center ${
                    activeTab === ac 
                    ? 'bg-blue-600 text-white shadow-lg' 
                    : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-100'
                  }`}
                >
                  {ac}
                </button>
              ))}
            </nav>
          </section>
        </div>

        <div className="p-4 border-t border-slate-800 bg-slate-950/20">
           <div className="p-4 bg-slate-800/30 rounded-2xl border border-slate-700/30">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-3 overflow-hidden">
                  <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-sm font-bold shadow-inner flex-shrink-0">
                    {user.name.charAt(0)}
                  </div>
                  <div className="overflow-hidden">
                    <p className="text-xs font-bold text-white truncate">{user.name}</p>
                    <p className="text-[10px] text-slate-500 truncate italic">{user.firm}</p>
                  </div>
                </div>
                <button 
                  onClick={handleLogout}
                  title="Logout"
                  className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-all"
                >
                  <LogoutIcon className="w-4 h-4" />
                </button>
              </div>
           </div>
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <main className="flex-grow flex flex-col ml-64 min-w-0 h-full overflow-hidden">
        {/* FIXED HEADER AND FILTER SECTION */}
        <div className="flex-shrink-0 bg-white border-b border-slate-200 no-print shadow-sm z-40">
          <header className="px-8 py-6 flex flex-col md:flex-row justify-between items-center">
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{activeTab} Monitor</h2>
              <div className="flex items-center space-x-2 mt-1">
                {lastRefreshed && (
                  <span className="text-[10px] bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-bold border border-blue-100">
                    Refreshed: {lastRefreshed.toLocaleTimeString()}
                  </span>
                )}
                {loading && loadingCategory && (
                  <span className="text-[10px] bg-amber-50 text-amber-600 px-2 py-0.5 rounded-full font-bold border border-amber-100 animate-pulse">
                    Scanning: {loadingCategory}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 mt-4 md:mt-0">
              <div className="relative" ref={exportMenuRef}>
                <button 
                  onClick={() => setShowExportMenu(!showExportMenu)}
                  className="flex items-center space-x-2 bg-white border border-slate-200 text-slate-700 px-5 py-3 rounded-xl text-sm font-bold hover:bg-slate-50 shadow-sm transition-all"
                >
                  <ExcelIcon className="w-4 h-4 text-slate-600" />
                  <span>Export Report</span>
                  <svg className={`w-3 h-3 transition-transform ${showExportMenu ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" /></svg>
                </button>
                
                {showExportMenu && (
                  <div className="absolute right-0 mt-3 w-72 bg-white border border-slate-200 rounded-2xl shadow-2xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
                    <button 
                      onClick={exportToExcel}
                      className="w-full flex items-center space-x-4 px-5 py-4 text-left hover:bg-slate-50 transition-colors border-b border-slate-100"
                    >
                      <div className="p-2 bg-green-50 rounded-xl">
                        <ExcelIcon className="w-5 h-5 text-green-600" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800">Excel Spreadsheet</p>
                        <p className="text-xs text-slate-400">Consulting-ready news intel</p>
                      </div>
                    </button>
                    <button 
                      onClick={exportToPDF}
                      className="w-full flex items-center space-x-4 px-5 py-4 text-left hover:bg-slate-50 transition-colors border-b border-slate-100"
                    >
                      <div className="p-2 bg-red-50 rounded-xl">
                        <PdfIcon className="w-5 h-5 text-red-600" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-slate-800">Executive Summary</p>
                        <p className="text-xs text-slate-400">Formal PDF report</p>
                      </div>
                    </button>
                    {trends.length > 0 && activeTab === AssetClass.ALL_PM_NEWS && (
                      <button 
                        onClick={exportTrendsToExcel}
                        className="w-full flex items-center space-x-4 px-5 py-4 text-left hover:bg-slate-50 transition-colors"
                      >
                        <div className="p-2 bg-blue-50 rounded-xl">
                          <ExcelIcon className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-800">Top Trends & Themes</p>
                          <p className="text-xs text-slate-400">Strategic Excel synthesis</p>
                        </div>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="flex bg-white border border-slate-200 p-1 rounded-xl shadow-sm gap-1">
                {activeTab !== AssetClass.ALL_PM_NEWS && (
                  <button 
                    onClick={() => handleSingleRefresh(activeTab)} 
                    disabled={loading} 
                    className={`flex items-center space-x-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all ${
                      loading ? 'opacity-50' : 'hover:bg-blue-50 text-blue-600'
                    }`}
                  >
                    <RefreshIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    <span>{loading ? 'Discovering...' : 'Refresh Current'}</span>
                  </button>
                )}
                <button 
                  onClick={handleRefreshAll} 
                  disabled={loading} 
                  className={`flex items-center space-x-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all ${
                    loading ? 'bg-slate-100 text-slate-400' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-md shadow-blue-100'
                  }`}
                >
                  <RefreshIcon className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  <span>{loading ? 'Sequential Scan...' : 'Refresh All'}</span>
                </button>
              </div>
            </div>
          </header>

          <div className="px-8 py-5 flex items-center space-x-8 border-t border-slate-100">
            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Time Horizon</span>
            <div className="flex bg-slate-100 p-1 rounded-xl">
              {(['1D', '1W', '1M'] as TimeFilter[]).map(f => (
                <button 
                  key={f} 
                  onClick={() => setTimeFilter(f)} 
                  className={`px-8 py-2.5 rounded-lg text-sm font-bold transition-all ${
                    timeFilter === f 
                    ? 'bg-white text-blue-600 shadow-sm border border-slate-200/50' 
                    : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {f === '1D' ? '1 Day' : f === '1W' ? '1 Week' : '30 Days'}
                </button>
              ))}
            </div>
            {error && <span className="text-red-500 text-[10px] font-bold max-w-sm truncate" title={error}>{error}</span>}
          </div>
        </div>

        {/* SCROLLABLE CONTENT AREA STARTING BELOW TIME HORIZON */}
        <div className="flex-grow overflow-y-auto p-8 custom-scrollbar">
          {activeTab === AssetClass.ALL_PM_NEWS && (
            <div className="mb-12 bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
              <div className="p-8 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h3 className="text-xl font-bold text-slate-800">Top 5 Trends & Themes</h3>
                  <p className="text-sm text-slate-500 italic">Synthesized intelligence for the {timeFilter} horizon</p>
                </div>
                <button 
                  onClick={handleGenerateTrends}
                  disabled={isGeneratingTrends || currentNews.length === 0}
                  className={`flex items-center space-x-2 px-6 py-3 rounded-xl text-sm font-bold transition-all shadow-sm ${
                    isGeneratingTrends || currentNews.length === 0
                    ? 'bg-slate-100 text-slate-400 border border-slate-200' 
                    : 'bg-white text-blue-600 border border-blue-200 hover:bg-blue-50'
                  }`}
                >
                  <RefreshIcon className={`w-4 h-4 ${isGeneratingTrends ? 'animate-spin' : ''}`} />
                  <span>{isGeneratingTrends ? 'Analyzing Insights...' : trends.length > 0 ? 'Regenerate Themes' : 'Generate Top 5 Themes'}</span>
                </button>
              </div>
              
              <div className="p-8">
                {isGeneratingTrends ? (
                  <div className="space-y-4">
                    {[1, 2, 3].map(i => (
                      <div key={i} className="h-20 bg-slate-50 rounded-2xl animate-pulse"></div>
                    ))}
                  </div>
                ) : trends.length > 0 ? (
                  <div className="space-y-6">
                    {trends.map((t, i) => (
                      <div key={i} className="group relative flex flex-col md:flex-row items-start md:items-center bg-slate-50/50 p-6 rounded-2xl border border-slate-100 hover:bg-white hover:border-blue-100 hover:shadow-lg hover:shadow-blue-500/5 transition-all">
                        <div className="flex-shrink-0 flex items-center space-x-4 mb-4 md:mb-0 md:w-1/3">
                          <span className="w-8 h-8 flex items-center justify-center bg-blue-600 text-white text-xs font-black rounded-lg shadow-md shrink-0">
                            {i + 1}
                          </span>
                          <div className="flex flex-col">
                            <h4 className="text-sm font-black text-slate-900 uppercase tracking-tight leading-tight pr-4">
                              {t.theme}
                            </h4>
                            <button 
                              onClick={() => setSelectedItemForPost(t)}
                              className="mt-2 flex items-center space-x-2 text-[10px] font-bold text-blue-600 hover:text-blue-800 transition-colors uppercase tracking-wider"
                            >
                              <LinkedInIcon color={LINKEDIN_BLUE} className="w-3 h-3" />
                              <span>Draft Strategic Post</span>
                            </button>
                          </div>
                        </div>
                        <div className="md:w-2/3 border-l-2 border-slate-200 md:pl-8 py-1 group-hover:border-blue-400 transition-colors">
                          <p className="text-xs text-slate-600 leading-relaxed italic">
                            {t.analysis}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-12">
                    <p className="text-sm text-slate-400 font-medium italic">
                      {currentNews.length === 0 
                        ? "Discover news first to unlock strategic synthesis." 
                        : "Click the button to generate a strategic thematic synthesis."}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {loading && currentNews.length === 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10">
              {[1, 2, 3, 4, 5, 6].map(i => (
                <div key={i} className="bg-white rounded-2xl h-96 border border-slate-200 animate-pulse shadow-sm"></div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-10 pb-12">
              {currentNews.length > 0 ? (
                currentNews.map((item) => (
                  <NewsCard key={item.id} news={item} onGeneratePost={setSelectedItemForPost} />
                ))
              ) : (
                <div className="col-span-full text-center py-56 bg-white/50 rounded-[2.5rem] border-2 border-dashed border-slate-200">
                  <div className="max-w-md mx-auto">
                    <p className="text-slate-400 font-semibold serif italic text-2xl mb-6">
                      {lastRefreshed ? "No news matches the criteria." : "Terminal idle. Manual refresh required."}
                    </p>
                    <button 
                      onClick={handleRefreshAll}
                      disabled={loading}
                      className={`px-10 py-4 text-white rounded-2xl font-bold shadow-xl shadow-blue-200 transition-all active:scale-[0.98] ${loading ? 'bg-slate-400' : 'bg-blue-600 hover:bg-blue-700'}`}
                    >
                      {loading ? 'Processing Queue...' : 'Trigger Intelligence Discovery'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
      <PostModal item={selectedItemForPost} onClose={() => setSelectedItemForPost(null)} />
    </div>
  );
};

export default App;
