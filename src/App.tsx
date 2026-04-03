/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  TrendingUp, 
  TrendingDown, 
  AlertTriangle, 
  Bell, 
  Clock, 
  BarChart3, 
  ShieldAlert,
  RefreshCw,
  Info,
  LogIn,
  LogOut,
  User as UserIcon,
  Repeat,
  History,
  ShieldCheck,
  CheckCircle2
} from 'lucide-react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  AreaChart,
  Area
} from 'recharts';
import { format } from 'date-fns';
import { cn } from './lib/utils';
import ReactMarkdown from 'react-markdown';
import { 
  auth, 
  db, 
  signInWithPopup, 
  googleProvider, 
  signOut,
  collection,
  onSnapshot,
  query,
  orderBy,
  limit,
  addDoc,
  serverTimestamp,
  doc,
  setDoc,
  getDoc
} from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { analyzeMarket, analyzeHistoricalImpact, getPreviousDayReview, getTrumpTweets } from './services/geminiService';

// Mock data for initial render
const MOCK_HISTORY = [
  { time: '09:30', gold: 2150, nasdaq: 16200, ashares: 3100 },
  { time: '10:00', gold: 2155, nasdaq: 16150, ashares: 3080 },
  { time: '10:30', gold: 2160, nasdaq: 16100, ashares: 3050 },
  { time: '11:00', gold: 2158, nasdaq: 16120, ashares: 3060 },
  { time: '11:30', gold: 2165, nasdaq: 16180, ashares: 3070 },
  { time: '13:00', gold: 2170, nasdaq: 16250, ashares: 3090 },
  { time: '14:00', gold: 2175, nasdaq: 16300, ashares: 3110 },
  { time: '15:00', gold: 2180, nasdaq: 16350, ashares: 3120 },
];

interface AnalysisData {
  trump: {
    statement: string;
    originalStatement: string;
    purpose: string;
    impact: string;
    timestamp: string;
  };
  market: {
    gold: string;
    nasdaq: string;
    ashares: string;
    etf515180: string;
    analysis: string;
  };
}

interface HistoricalEvent {
  date: string;
  event: string;
  reaction: string;
  significance: string;
  gold: number;
  nasdaq: number;
  ashares: number;
  etf515180: number;
  isTrumpEvent: boolean;
}

interface ChartPoint {
  date: string;
  gold: number;
  nasdaq: number;
  ashares: number;
  etf515180: number;
  event: string | null;
  isTrumpEvent?: boolean;
  marketEvent?: {
    type: 'rise' | 'fall';
    reason: string;
  } | null;
}

interface HistoricalData {
  events: HistoricalEvent[];
  series: ChartPoint[];
}

interface PreviousDayReview {
  date: string;
  gold: { close: string; change: string; summary: string };
  nasdaq: { close: string; change: string; summary: string };
  ashares: { close: string; change: string; summary: string };
  etf515180: { close: string; change: string; summary: string };
  overallSummary: string;
  outlook: string;
}

interface TrumpTweet {
  content: string;
  originalContent: string;
  timestamp: string;
  hasMarketImpact: boolean;
  impactAnalysis?: string;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [data, setData] = useState<AnalysisData | null>(null);
  const [historicalData, setHistoricalData] = useState<HistoricalData | null>(null);
  const [previousDayReview, setPreviousDayReview] = useState<PreviousDayReview | null>(null);
  const [trumpTweets, setTrumpTweets] = useState<TrumpTweet[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [repoHandled, setRepoHandled] = useState<string[]>([]);

  // Check repo handled status on mount
  useEffect(() => {
    const stored = localStorage.getItem('sentinel_repo_handled');
    if (stored) {
      const { date, handled } = JSON.parse(stored);
      if (date === format(new Date(), 'yyyy-MM-dd')) {
        setRepoHandled(handled);
      } else {
        localStorage.removeItem('sentinel_repo_handled');
      }
    }
  }, []);

  const handleRepoClick = (id: string) => {
    const newHandled = [...repoHandled, id];
    setRepoHandled(newHandled);
    localStorage.setItem('sentinel_repo_handled', JSON.stringify({
      date: format(new Date(), 'yyyy-MM-dd'),
      handled: newHandled
    }));
  };

  const repoReminders = [
    { id: 'repo_1', time: '13:30', title: '1天期逆回购', desc: '午后利率通常较高，建议关注操作机会。' },
    { id: 'repo_2', time: '14:30', title: '2/3天期逆回购', desc: '尾盘前最后操作窗口，关注跨周/跨节收益。' },
    { id: 'repo_3', time: '15:15', title: '1天期逆回购', desc: '最后15分钟，利率可能出现大幅波动。' },
  ];

  const xueqiuArticles = [
    {
      title: "2026年全球宏观策略展望：波动中的确定性",
      summary: "在当前复杂的国际局势下，投资者应关注防御性资产与红利策略的结合。本文深入探讨了美联储政策转向对新兴市场的影响，并分析了A股核心资产的估值修复路径。",
      link: "https://xueqiu.com/today"
    },
    {
      title: "红利指数为何成为当下的避风港？",
      summary: "高股息资产在低利率环境下具有极高的配置价值。通过对比历史数据，我们发现红利策略在市场震荡期表现出极强的韧性，是长期稳健投资者的首选。",
      link: "https://xueqiu.com/today"
    },
    {
      title: "科技股估值逻辑重构：从增长到质量",
      summary: "随着AI产业进入应用爆发期，科技公司的竞争壁垒正从单一的技术领先转向生态构建。本文分析了纳斯达克100成份股的最新财报表现，揭示了未来的投资机会。",
      link: "https://xueqiu.com/today"
    }
  ];

  const navItems = [
    { id: 'review', label: '昨日回顾', icon: <Clock className="w-4 h-4" /> },
    { id: 'charts', label: '市场图表', icon: <TrendingUp className="w-4 h-4" /> },
    { id: 'trump', label: '川普监控', icon: <AlertTriangle className="w-4 h-4" /> },
    { id: 'history', label: '年度回顾', icon: <History className="w-4 h-4" /> },
    { id: 'repo', label: '逆回购', icon: <Repeat className="w-4 h-4" /> },
    { id: 'xueqiu', label: '雪球精选', icon: <BarChart3 className="w-4 h-4" /> },
  ];
  const [loadingTweets, setLoadingTweets] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(new Date());
  const [reminders, setReminders] = useState<string[]>([]);
  const [isAuthReady, setIsAuthReady] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setIsAuthReady(true);
    });
    return () => unsubscribe();
  }, []);

  const fetchHistory = async (retries = 2) => {
    setLoadingHistory(true);
    try {
      const history = await analyzeHistoricalImpact();
      // Ensure each series item has an isEvent flag for the chart
      const processedHistory = {
        ...history,
        series: history.series.map((item: any) => ({
          ...item,
          isEvent: !!item.event || !!item.marketEvent
        }))
      };
      setHistoricalData(processedHistory as HistoricalData);
    } catch (err) {
      console.error('History fetch error:', err);
      if (retries > 0) {
        console.log(`Retrying history fetch... (${retries} left)`);
        setTimeout(() => fetchHistory(retries - 1), 2000);
      }
    } finally {
      setLoadingHistory(false);
    }
  };

  const fetchPreviousDayReview = async () => {
    try {
      const review = await getPreviousDayReview();
      setPreviousDayReview(review as PreviousDayReview);
    } catch (err) {
      console.error('Previous day review fetch error:', err);
    }
  };

  const fetchTrumpTweets = async () => {
    setLoadingTweets(true);
    try {
      const tweets = await getTrumpTweets();
      setTrumpTweets(tweets);
    } catch (err) {
      console.error('Trump tweets fetch error:', err);
    } finally {
      setLoadingTweets(false);
    }
  };

  useEffect(() => {
    if (user) {
      // Stagger fetches to avoid hitting rate limits or timeouts
      const timer1 = setTimeout(() => fetchHistory(), 100);
      const timer2 = setTimeout(() => fetchPreviousDayReview(), 1500);
      const timer3 = setTimeout(() => fetchTrumpTweets(), 3000);
      
      return () => {
        clearTimeout(timer1);
        clearTimeout(timer2);
        clearTimeout(timer3);
      };
    }
  }, [user]);

  const requestNotificationPermission = async () => {
    if ("Notification" in window) {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        new Notification("市场哨兵已启动", { body: "您将收到重要市场异动提醒。" });
      }
    }
  };

  useEffect(() => {
    requestNotificationPermission();
  }, []);

  // Listen for analysis from Firestore
  useEffect(() => {
    if (!isAuthReady || !user) return;

    const q = query(collection(db, 'analysis'), orderBy('createdAt', 'desc'), limit(1));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      if (!snapshot.empty) {
        const docData = snapshot.docs[0].data() as AnalysisData;
        setData(docData);
        setLastUpdate(new Date());
      }
      setLoading(false);
    }, (error) => {
      console.error("Firestore Error:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [isAuthReady, user]);

  const fetchData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const analysis = await analyzeMarket();
      // Only admins can write to 'analysis' collection per rules
      // For now, we'll try to write it. If it fails, it means the user isn't an admin.
      await addDoc(collection(db, 'analysis'), {
        ...analysis,
        createdAt: serverTimestamp()
      });
    } catch (err) {
      console.error('Fetch/Write error:', err);
      // Fallback: if write fails, just show the local analysis
      const analysis = await analyzeMarket();
      setData(analysis as AnalysisData);
    } finally {
      setLoading(false);
    }
  };

  const login = () => signInWithPopup(auth, googleProvider);
  const logout = () => signOut(auth);

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-[#1C1917] p-4 border border-[#3F3F46] rounded-xl shadow-2xl max-w-[280px] backdrop-blur-md bg-opacity-90">
          <p className="text-[10px] font-bold text-[#A8A29E] mb-2 uppercase tracking-widest border-b border-[#292524] pb-1">{label}</p>
          <div className="space-y-2 mb-3">
            {payload.map((p: any, i: number) => (
              <div key={i} className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: p.color }} />
                  <span className="text-[10px] font-bold text-[#D4D4D8] uppercase">{p.name}</span>
                </div>
                <span className="text-xs font-mono font-bold text-white">{p.value}</span>
              </div>
            ))}
          </div>
          {data.isTrumpEvent && data.event && (
            <div className="mt-2 pt-2 border-t border-[#292524]">
              <div className="flex items-center gap-1.5 text-orange-500 mb-1">
                <AlertTriangle className="w-3 h-3" />
                <span className="text-[9px] font-black uppercase tracking-tighter">川普言论监控</span>
              </div>
              <p className="text-[11px] font-medium leading-relaxed text-[#D4D4D8]">{data.event}</p>
            </div>
          )}
          {data.marketEvent && (
            <div className="mt-2 pt-2 border-t border-[#292524]">
              <div className={cn("flex items-center gap-1.5 mb-1", data.marketEvent.type === 'rise' ? "text-red-500" : "text-green-500")}>
                {data.marketEvent.type === 'rise' ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                <span className="text-[9px] font-black uppercase tracking-tighter">市场异动警报</span>
              </div>
              <p className="text-[11px] font-medium leading-relaxed text-[#D4D4D8]">{data.marketEvent.reason}</p>
            </div>
          )}
        </div>
      );
    }
    return null;
  };

  const MarketChart = ({ 
    title, 
    dataKeys, 
    colors, 
    data, 
    names,
    yAxisIds = ["left", "left"] 
  }: { 
    title: string, 
    dataKeys: string[], 
    colors: string[], 
    data: ChartPoint[], 
    names?: string[],
    yAxisIds?: string[]
  }) => {
    const [range, setRange] = useState<'1M' | '3M' | '6M' | '1Y'>('1Y');
    
    const filteredData = useMemo(() => {
      if (!data || data.length === 0) return [];
      const now = new Date();
      const months = range === '1M' ? 1 : range === '3M' ? 3 : range === '6M' ? 6 : 12;
      const cutoff = new Date(now);
      cutoff.setMonth(now.getMonth() - months);
      
      return data.filter(item => new Date(item.date) >= cutoff);
    }, [data, range]);

    const ranges: ('1M' | '3M' | '6M' | '1Y')[] = ['1M', '3M', '6M', '1Y'];

    return (
      <div className="bg-[#1C1917] rounded-2xl border border-[#292524] p-6 shadow-2xl overflow-hidden relative group">
        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-orange-600 via-red-600 to-blue-600 opacity-50" />
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-8 gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#292524] flex items-center justify-center border border-[#3F3F46]">
              <BarChart3 className="w-5 h-5 text-orange-500" />
            </div>
            <div>
              <h2 className="font-bold text-lg text-white tracking-tight">{title}</h2>
              <p className="text-[10px] font-mono text-[#A8A29E] uppercase tracking-widest">Market Intelligence Sentinel</p>
            </div>
          </div>
          
          <div className="flex bg-[#292524] p-1 rounded-lg border border-[#3F3F46]">
            {ranges.map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={cn(
                  "px-3 py-1 text-[10px] font-bold rounded transition-all",
                  range === r 
                    ? "bg-orange-600 text-white shadow-lg" 
                    : "text-[#A8A29E] hover:text-white hover:bg-[#3F3F46]"
                )}
              >
                {r}
              </button>
            ))}
          </div>
        </div>
        
        <div className="h-[280px] w-full -ml-4">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={filteredData}>
              <defs>
                {dataKeys.map((key, i) => (
                  <linearGradient key={key} id={`color${key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={colors[i]} stopOpacity={0.2}/>
                    <stop offset="95%" stopColor={colors[i]} stopOpacity={0}/>
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#292524" />
              <XAxis 
                dataKey="date" 
                axisLine={false} 
                tickLine={false} 
                tick={{fontSize: 10, fill: '#71717A', fontWeight: 600}} 
                dy={10}
              />
              <YAxis 
                yAxisId="left"
                orientation="left"
                hide={false}
                axisLine={false}
                tickLine={false}
                tick={{fontSize: 9, fill: colors[0], fontWeight: 700}}
                domain={['auto', 'auto']}
                width={40}
              />
              {yAxisIds.includes("right") && (
                <YAxis 
                  yAxisId="right"
                  orientation="right"
                  hide={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{fontSize: 9, fill: colors[1], fontWeight: 700}}
                  domain={['auto', 'auto']}
                  width={40}
                />
              )}
              <Tooltip content={<CustomTooltip />} />
              {dataKeys.map((key, i) => (
                <Area 
                  key={key}
                  yAxisId={yAxisIds[i] || "left"}
                  type="monotone" 
                  dataKey={key} 
                  name={names ? names[i] : title}
                  stroke={colors[i]} 
                  fillOpacity={1} 
                  fill={`url(#color${key})`} 
                  strokeWidth={2.5}
                  activeDot={{ r: 6, strokeWidth: 2, stroke: '#1C1917' }}
                  dot={i === 0 ? (props: any) => {
                    const { cx, cy, payload } = props;
                    const handleDotClick = () => {
                      const query = payload.isTrumpEvent ? `Trump ${payload.event}` : payload.marketEvent?.reason;
                      if (query) {
                        window.open(`https://www.google.com/search?q=${encodeURIComponent(query + ' market impact')}`, '_blank');
                      }
                    };

                    if (payload.isTrumpEvent && payload.event) {
                      return (
                        <foreignObject 
                          key={`trump-${cx}`} 
                          x={cx - 12} 
                          y={cy - 12} 
                          width={24} 
                          height={24}
                          onClick={handleDotClick}
                          className="cursor-pointer"
                        >
                          <img 
                            src="https://img.icons8.com/color/48/donald-trump.png" 
                            alt="Trump"
                            className="w-6 h-6 rounded-full border-2 border-[#1C1917] shadow-xl hover:scale-125 transition-transform"
                            referrerPolicy="no-referrer"
                          />
                        </foreignObject>
                      );
                    }
                    if (payload.marketEvent) {
                      return (
                        <circle 
                          key={`market-${cx}`} 
                          cx={cx} 
                          cy={cy} 
                          r={5} 
                          fill={payload.marketEvent.type === 'rise' ? "#EF4444" : "#22C55E"} 
                          stroke="#1C1917" 
                          strokeWidth={2} 
                          className="cursor-pointer hover:r-7 transition-all"
                          onClick={handleDotClick}
                        />
                      );
                    }
                    return null;
                  } : undefined}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
        
        <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-4 pt-6 border-t border-[#292524]">
          <div className="flex flex-wrap items-center gap-6">
            {dataKeys.map((key, i) => (
              <div key={key} className="flex items-center gap-2">
                <div className="w-3 h-1 rounded-full" style={{ backgroundColor: colors[i] }} />
                <span className="text-[10px] font-bold text-[#A8A29E] uppercase tracking-wider">{names ? names[i] : title}</span>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 text-[10px] font-bold text-[#71717A] uppercase tracking-widest">
            <div className="flex items-center gap-1.5">
              <img src="https://img.icons8.com/color/48/donald-trump.png" className="w-3.5 h-3.5 rounded-full grayscale group-hover:grayscale-0 transition-all" alt="" />
              <span>川普言论</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-[#EF4444] shadow-[0_0_8px_rgba(239,68,68,0.5)]" />
              <span>上涨</span>
            </div>
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-[#22C55E] shadow-[0_0_8px_rgba(34,197,94,0.5)]" />
              <span>下跌</span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // Check for reminders (10 AM and 2 PM)
  useEffect(() => {
    const checkReminders = () => {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      
      // Simple check for 10:00 and 14:00
      if (hours === 10 && minutes === 0) {
        setReminders(prev => [...new Set([...prev, "⏰ 10:00 AM: 请操作国债逆回购！"])]);
      }
      if (hours === 14 && minutes === 0) {
        setReminders(prev => [...new Set([...prev, "⏰ 02:00 PM: 请操作国债逆回购！"])]);
      }
    };

    const timer = setInterval(checkReminders, 60000);
    return () => clearInterval(timer);
  }, []);

  const marketStatus = useMemo(() => {
    if (!data) return null;
    return {
      goldAlert: data.market.gold.includes('跌') || data.market.gold.includes('涨'),
      nasdaqAlert: data.market.nasdaq.includes('跌') || data.market.nasdaq.includes('涨'),
      asharesAlert: data.market.ashares.includes('跌') || data.market.ashares.includes('涨'),
      etfAlert: data.market.etf515180.includes('跌') || data.market.etf515180.includes('涨'),
    };
  }, [data]);

  return (
    <div className="min-h-screen bg-[#0C0A09] text-[#E7E5E4] font-sans selection:bg-orange-500/30">
      {/* Header */}
      <header className="border-b border-[#292524] bg-[#1C1917]/80 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-gradient-to-br from-orange-500 to-red-600 rounded-xl flex items-center justify-center shadow-lg shadow-orange-900/20">
              <ShieldAlert className="text-white w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tighter text-white uppercase italic">
                市场哨兵 <span className="text-orange-500 not-italic font-light">SENTINEL</span>
              </h1>
              <p className="text-[9px] font-mono text-[#71717A] uppercase tracking-[0.2em]">Advanced Market Intelligence System</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            {user ? (
              <div className="hidden md:flex items-center gap-6">
                <button 
                  onClick={requestNotificationPermission}
                  className="flex items-center gap-2 px-4 py-2 bg-[#292524] border border-[#3F3F46] rounded-xl hover:bg-[#3F3F46] transition-all text-xs font-bold text-[#D4D4D8]"
                >
                  <Bell className="w-4 h-4 text-orange-500" />
                  <span>实时预警</span>
                </button>
                <div className="flex items-center gap-3 px-4 py-2 bg-[#292524] rounded-xl border border-[#3F3F46]">
                  <div className="w-6 h-6 rounded-full bg-orange-500 flex items-center justify-center text-[10px] font-bold">
                    {user.displayName?.charAt(0)}
                  </div>
                  <span className="text-xs font-bold text-white">{user.displayName}</span>
                </div>
                <button 
                  onClick={logout}
                  className="p-2.5 hover:bg-red-500/10 text-[#71717A] hover:text-red-500 rounded-xl transition-all border border-transparent hover:border-red-500/20"
                  title="退出系统"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <button 
                onClick={login}
                className="flex items-center gap-2 px-6 py-2.5 bg-orange-600 text-white rounded-xl hover:bg-orange-700 transition-all font-black text-xs uppercase tracking-widest shadow-lg shadow-orange-900/20"
              >
                <LogIn className="w-4 h-4" />
                接入系统
              </button>
            )}
            <div className="flex items-center gap-3 pl-6 border-l border-[#292524]">
              <div className="flex flex-col items-end">
                <span className="text-[9px] font-mono text-[#71717A] uppercase">System Time</span>
                <span className="text-xs font-mono font-bold text-orange-500">{format(lastUpdate, 'HH:mm:ss')}</span>
              </div>
              <button 
                onClick={fetchData}
                disabled={loading}
                className="p-2.5 bg-[#292524] hover:bg-[#3F3F46] rounded-xl border border-[#3F3F46] transition-all disabled:opacity-50 group"
              >
                <RefreshCw className={cn("w-4 h-4 text-[#A8A29E] group-hover:text-white", loading && "animate-spin")} />
              </button>
            </div>
          </div>
        </div>
        
        {/* Navigation Bar */}
        {user && (
          <nav className="border-t border-[#292524] bg-[#1C1917]/50 overflow-x-auto scrollbar-none">
            <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 py-2">
              {navItems.map((item) => (
                <button
                  key={item.id}
                  onClick={() => document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="flex items-center gap-2 px-4 py-2 text-[11px] font-bold text-[#71717A] hover:text-orange-500 hover:bg-orange-500/5 rounded-lg transition-all whitespace-nowrap group"
                >
                  <span className="text-[#3F3F46] group-hover:text-orange-500 transition-colors">{item.icon}</span>
                  {item.label}
                </button>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main className="max-w-7xl mx-auto p-4 md:p-6 space-y-6">
        {!user && isAuthReady && (
          <div className="bg-white rounded-2xl border border-[#E7E5E4] p-12 text-center space-y-4 shadow-sm">
            <div className="w-16 h-16 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center mx-auto mb-4">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight">欢迎来到市场哨兵</h2>
            <p className="text-[#78716C] max-w-md mx-auto">
              登录您的 Google 账号以开启实时市场监控、川普言论分析以及交易提醒功能。
            </p>
            <button 
              onClick={login}
              className="inline-flex items-center gap-2 px-8 py-3 bg-orange-600 text-white rounded-xl hover:bg-orange-700 transition-all font-bold shadow-lg shadow-orange-200"
            >
              <LogIn className="w-5 h-5" />
              立即登录
            </button>
          </div>
        )}

        {user && (
          <>
            {/* Previous Trading Day Review - Moved to Top */}
            {previousDayReview && (
              <section id="review" className="bg-[#1C1917] rounded-2xl border border-[#292524] p-8 shadow-2xl relative overflow-hidden group scroll-mt-32">
                <div className="absolute top-0 right-0 p-8 opacity-[0.03] group-hover:opacity-[0.05] transition-opacity">
                  <Clock className="w-32 h-32" />
                </div>
                <div className="flex items-center justify-between mb-8">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                      <Clock className="text-blue-500 w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-bold text-lg text-white">上个交易日回顾</h2>
                      <p className="text-[10px] font-mono text-[#71717A] uppercase tracking-widest">Historical Performance Review</p>
                    </div>
                  </div>
                  <span className="px-3 py-1 bg-[#292524] text-blue-400 text-[10px] font-mono font-bold rounded-lg border border-[#3F3F46]">
                    {previousDayReview.date}
                  </span>
                </div>
                
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
                  <div className="lg:col-span-5 grid grid-cols-2 gap-4">
                    <div className="p-4 bg-[#292524] rounded-2xl border border-[#3F3F46] hover:border-amber-500/30 transition-all group/item">
                      <p className="text-[9px] font-bold text-amber-500 uppercase mb-2 tracking-widest">黄金 AU9999</p>
                      <div className="flex items-baseline justify-between">
                        <p className="text-lg font-mono font-black text-white">{previousDayReview.gold.close}</p>
                        <p className={cn("text-xs font-bold", previousDayReview.gold.change.includes('-') ? "text-green-500" : "text-red-500")}>
                          {previousDayReview.gold.change}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 bg-[#292524] rounded-2xl border border-[#3F3F46] hover:border-blue-500/30 transition-all group/item">
                      <p className="text-[9px] font-bold text-blue-500 uppercase mb-2 tracking-widest">纳斯达克 100</p>
                      <div className="flex items-baseline justify-between">
                        <p className="text-lg font-mono font-black text-white">{previousDayReview.nasdaq.close}</p>
                        <p className={cn("text-xs font-bold", previousDayReview.nasdaq.change.includes('-') ? "text-green-500" : "text-red-500")}>
                          {previousDayReview.nasdaq.change}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 bg-[#292524] rounded-2xl border border-[#3F3F46] hover:border-red-500/30 transition-all group/item">
                      <p className="text-[9px] font-bold text-red-500 uppercase mb-2 tracking-widest">A股沪深300</p>
                      <div className="flex items-baseline justify-between">
                        <p className="text-lg font-mono font-black text-white">{previousDayReview.ashares.close}</p>
                        <p className={cn("text-xs font-bold", previousDayReview.ashares.change.includes('-') ? "text-green-600" : "text-red-600")}>
                          {previousDayReview.ashares.change}
                        </p>
                      </div>
                    </div>
                    <div className="p-4 bg-[#292524] rounded-2xl border border-[#3F3F46] hover:border-pink-500/30 transition-all group/item">
                      <p className="text-[9px] font-bold text-pink-500 uppercase mb-2 tracking-widest">红利 ETF (515180)</p>
                      <div className="flex items-baseline justify-between">
                        <p className="text-lg font-mono font-black text-white">{previousDayReview.etf515180.close}</p>
                        <p className={cn("text-xs font-bold", previousDayReview.etf515180.change.includes('-') ? "text-green-600" : "text-red-600")}>
                          {previousDayReview.etf515180.change}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-7 grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="p-6 bg-[#292524]/50 rounded-2xl border border-[#3F3F46] relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-1 h-full bg-blue-500/30" />
                      <p className="text-[9px] font-bold text-[#71717A] uppercase mb-4 tracking-widest">核心驱动因素分析</p>
                      <p className="text-xs text-[#D4D4D8] leading-relaxed font-medium">{previousDayReview.overallSummary}</p>
                    </div>
                    <div className="p-6 bg-orange-500/5 rounded-2xl border border-orange-500/20 relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-1 h-full bg-orange-500/50" />
                      <p className="text-[9px] font-bold text-orange-500 uppercase mb-4 tracking-widest">今日交易展望</p>
                      <p className="text-xs text-orange-100 leading-relaxed font-bold italic">"{previousDayReview.outlook}"</p>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* Reminders & Critical Alerts */}
        {(reminders.length > 0 || (marketStatus && (marketStatus.goldAlert || marketStatus.nasdaqAlert || marketStatus.asharesAlert))) && (
          <div className="space-y-3">
            {reminders.map((r, i) => (
              <div key={i} className="bg-orange-50 border-l-4 border-orange-500 p-4 flex items-center justify-between rounded-r-lg shadow-sm">
                <div className="flex items-center gap-3">
                  <Bell className="text-orange-600 w-5 h-5" />
                  <span className="font-medium text-orange-900">{r}</span>
                </div>
                <button onClick={() => setReminders(reminders.filter((_, idx) => idx !== i))} className="text-orange-400 hover:text-orange-600">
                  <Info className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Left Column: Trump Monitoring & History */}
                <div className="lg:col-span-2 space-y-6">
                  {/* Market Charts - Separated */}
                  <div id="charts" className="space-y-6 scroll-mt-32">
                    {historicalData ? (
                      <>
                        <MarketChart 
                          title="黄金 AU9999 (CNY/g)" 
                          dataKeys={["gold"]} 
                          colors={["#F59E0B"]} 
                          data={historicalData.series} 
                        />
                        <MarketChart 
                          title="纳斯达克 100 (Nasdaq)" 
                          dataKeys={["nasdaq"]} 
                          colors={["#3B82F6"]} 
                          data={historicalData.series} 
                        />
                        <MarketChart 
                          title="A股指数 & 红利 ETF (515180)" 
                          dataKeys={["ashares", "etf515180"]} 
                          colors={["#EF4444", "#EC4899"]} 
                          names={["A股指数", "红利 ETF"]}
                          yAxisIds={["left", "right"]}
                          data={historicalData.series} 
                        />
                      </>
                    ) : (
                      <div className="space-y-6">
                        {[1, 2, 3].map(i => <div key={i} className="h-64 bg-white rounded-2xl border border-[#E7E5E4] animate-pulse" />)}
                      </div>
                    )}
                  </div>

                  <section id="trump" className="bg-[#1C1917] rounded-2xl border border-[#292524] overflow-hidden shadow-2xl scroll-mt-32">
                    <div className="p-8 border-b border-[#292524] flex items-center justify-between bg-[#1C1917]">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-red-500/10 flex items-center justify-center border border-red-500/20">
                          <AlertTriangle className="text-red-500 w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="font-bold text-lg text-white">川普言论监控</h2>
                          <p className="text-[10px] font-mono text-[#71717A] uppercase tracking-widest">Real-time X (Twitter) Intelligence</p>
                        </div>
                      </div>
                      <button 
                        onClick={fetchTrumpTweets}
                        disabled={loadingTweets}
                        className="px-4 py-2 bg-[#292524] border border-[#3F3F46] rounded-xl hover:bg-[#3F3F46] transition-all text-xs font-bold text-orange-500 flex items-center gap-2 group"
                      >
                        <RefreshCw className={cn("w-3.5 h-3.5 group-hover:rotate-180 transition-transform duration-500", loadingTweets && "animate-spin")} />
                        同步数据
                      </button>
                    </div>
                    <div className="p-0 max-h-[600px] overflow-y-auto scrollbar-thin scrollbar-thumb-[#3F3F46] scrollbar-track-transparent">
                      {loadingTweets && trumpTweets.length === 0 ? (
                        <div className="p-8 space-y-6">
                          {[1, 2, 3].map(i => (
                            <div key={i} className="animate-pulse space-y-3">
                              <div className="h-4 bg-[#292524] rounded w-1/4"></div>
                              <div className="h-20 bg-[#292524] rounded-xl"></div>
                            </div>
                          ))}
                        </div>
                      ) : trumpTweets.length > 0 ? (
                        <div className="divide-y divide-[#292524]">
                          {[...trumpTweets]
                            .sort((a, b) => (a.hasMarketImpact === b.hasMarketImpact ? 0 : a.hasMarketImpact ? -1 : 1))
                            .map((tweet, idx) => (
                              <div key={idx} className={cn("p-8 transition-all hover:bg-[#292524]/50 relative group/tweet", tweet.hasMarketImpact && "bg-orange-500/[0.02]")}>
                                {tweet.hasMarketImpact && <div className="absolute left-0 top-0 w-1 h-full bg-orange-500 shadow-[0_0_15px_rgba(249,115,22,0.3)]" />}
                                <div className="flex items-start justify-between mb-4">
                                  <div className="flex items-center gap-3">
                                    <span className="text-[10px] font-mono text-[#71717A] uppercase tracking-widest">{tweet.timestamp}</span>
                                    {tweet.hasMarketImpact && (
                                      <span className="px-2 py-0.5 bg-orange-500/10 text-orange-500 text-[9px] font-black rounded border border-orange-500/20 uppercase animate-pulse">
                                        Critical Impact
                                      </span>
                                    )}
                                  </div>
                                  <button 
                                    onClick={() => window.open(`https://www.google.com/search?q=${encodeURIComponent('Trump ' + tweet.content + ' market impact')}`, '_blank')}
                                    className="text-[#3F3F46] hover:text-orange-500 transition-colors p-1"
                                  >
                                    <Info className="w-4 h-4" />
                                  </button>
                                </div>
                                <div className="space-y-4 mb-4">
                                  <p className="text-[#E7E5E4] leading-relaxed font-bold text-sm">
                                    {tweet.content}
                                  </p>
                                  <p className="text-xs text-[#71717A] italic border-l-2 border-[#3F3F46] pl-4 font-medium">
                                    {tweet.originalContent}
                                  </p>
                                </div>
                                {tweet.hasMarketImpact && tweet.impactAnalysis && (
                                  <div className="p-4 bg-orange-500/5 rounded-xl border border-orange-500/10 text-[11px] text-orange-200 leading-relaxed font-medium">
                                    <span className="font-black text-orange-500 mr-2 uppercase tracking-tighter">Sentinel Analysis:</span>
                                    {tweet.impactAnalysis}
                                  </div>
                                )}
                              </div>
                            ))}
                        </div>
                      ) : (
                        <div className="p-16 text-center">
                          <p className="text-[#71717A] italic text-sm">暂无最新言论数据</p>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Historical Impact Timeline */}
                  <section id="history" className="bg-[#1C1917] rounded-2xl border border-[#292524] p-8 shadow-2xl relative overflow-hidden scroll-mt-32">
                    <div className="flex items-center justify-between mb-10">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center border border-orange-500/20">
                          <Clock className="text-orange-500 w-5 h-5" />
                        </div>
                        <div>
                          <h2 className="font-bold text-lg text-white">年度影响力回顾</h2>
                          <p className="text-[10px] font-mono text-[#71717A] uppercase tracking-widest">12-Month Strategic Timeline</p>
                        </div>
                      </div>
                      <button 
                        onClick={() => fetchHistory()}
                        disabled={loadingHistory}
                        className="px-4 py-2 bg-[#292524] border border-[#3F3F46] rounded-xl hover:bg-[#3F3F46] transition-all text-xs font-bold text-orange-500 flex items-center gap-2 group"
                      >
                        <RefreshCw className={cn("w-3.5 h-3.5 group-hover:rotate-180 transition-transform duration-500", loadingHistory && "animate-spin")} />
                        刷新回顾
                      </button>
                    </div>

                    <div className="space-y-12 relative before:absolute before:left-[19px] before:top-2 before:bottom-2 before:w-[1px] before:bg-gradient-to-b before:from-orange-500/50 before:via-[#292524] before:to-transparent">
                      {loadingHistory && (!historicalData || historicalData.events.length === 0) ? (
                        <div className="space-y-8 pl-12">
                          {[1, 2, 3].map(i => (
                            <div key={i} className="animate-pulse space-y-3">
                              <div className="h-4 bg-[#292524] rounded w-24"></div>
                              <div className="h-16 bg-[#292524] rounded-xl"></div>
                            </div>
                          ))}
                        </div>
                      ) : historicalData?.events.map((item, idx) => (
                        <div key={idx} className="relative pl-12 group/item">
                          <div className={cn(
                            "absolute left-0 top-1.5 w-10 h-10 -ml-[19px] bg-[#1C1917] border border-[#292524] rounded-xl flex items-center justify-center z-10 group-hover/item:border-orange-500/50 transition-all shadow-xl",
                            item.isTrumpEvent ? "shadow-orange-900/10" : (item.reaction.includes('涨') || item.reaction.includes('升') ? "shadow-red-900/10" : "shadow-green-900/10")
                          )}>
                            {item.isTrumpEvent ? (
                              <img src="https://img.icons8.com/color/48/donald-trump.png" className="w-5 h-5 rounded-full" alt="" />
                            ) : (
                              <div className={cn("w-2.5 h-2.5 rounded-full shadow-[0_0_10px_rgba(0,0,0,0.5)]", item.reaction.includes('涨') || item.reaction.includes('升') ? "bg-red-500" : "bg-green-500")} />
                            )}
                          </div>
                          <div className="space-y-3">
                            <div className="flex items-center gap-3">
                              <span className={cn(
                                "text-[10px] font-mono font-bold px-3 py-1 rounded-lg uppercase tracking-widest border",
                                item.isTrumpEvent ? "text-orange-500 bg-orange-500/5 border-orange-500/20" : (item.reaction.includes('涨') || item.reaction.includes('升') ? "text-red-500 bg-red-500/5 border-red-500/20" : "text-green-500 bg-green-500/5 border-green-500/20")
                              )}>
                                {item.date}
                              </span>
                              {item.isTrumpEvent && <span className="text-[9px] font-black text-orange-500/50 uppercase tracking-tighter">Trump Strategic Impact</span>}
                            </div>
                            <h3 className="font-bold text-white text-base leading-tight group-hover/item:text-orange-400 transition-colors">{item.event}</h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                              <div className="p-4 bg-[#292524]/50 rounded-xl border border-[#3F3F46]">
                                <span className="text-[9px] font-bold text-[#71717A] uppercase block mb-2 tracking-widest">市场反应</span>
                                <p className="text-xs text-[#D4D4D8] leading-relaxed">{item.reaction}</p>
                              </div>
                              <div className="p-4 bg-[#292524]/50 rounded-xl border border-[#3F3F46]">
                                <span className="text-[9px] font-bold text-[#71717A] uppercase block mb-2 tracking-widest">长期意义</span>
                                <p className="text-xs text-[#D4D4D8] leading-relaxed">{item.significance}</p>
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

            {/* Market Charts - REMOVED OLD SECTION */}
          </div>

          {/* Right Column: Market Analysis & Alerts */}
          <div className="space-y-6">
            <section id="repo" className="bg-[#1C1917] rounded-2xl border border-[#292524] p-8 shadow-2xl relative overflow-hidden scroll-mt-32">
              <div className="absolute top-0 right-0 p-8 opacity-[0.03]">
                <Repeat className="w-32 h-32" />
              </div>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                  <Repeat className="text-blue-500 w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-lg text-white">国债逆回购提醒</h2>
                  <p className="text-[10px] font-mono text-[#71717A] uppercase tracking-widest">Treasury Bond Reverse Repo</p>
                </div>
              </div>
              
              <div className="space-y-4">
                {repoReminders.filter(r => !repoHandled.includes(r.id)).length > 0 ? (
                  repoReminders.filter(r => !repoHandled.includes(r.id)).map((item) => (
                    <div key={item.id} className="p-5 bg-[#292524] border border-[#3F3F46] rounded-2xl hover:border-blue-500/30 transition-all group">
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 bg-blue-500/10 text-blue-500 text-[10px] font-mono font-bold rounded border border-blue-500/20">
                            {item.time}
                          </span>
                          <span className="text-xs font-bold text-white">{item.title}</span>
                        </div>
                        <button 
                          onClick={() => handleRepoClick(item.id)}
                          className="p-1.5 bg-[#1C1917] border border-[#3F3F46] rounded-lg text-[#71717A] hover:text-green-500 hover:border-green-500/30 transition-all"
                          title="标记为已操作"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                        </button>
                      </div>
                      <p className="text-[11px] text-[#A1A1AA] leading-relaxed">{item.desc}</p>
                    </div>
                  ))
                ) : (
                  <div className="p-8 text-center bg-[#292524]/30 rounded-2xl border border-dashed border-[#3F3F46]">
                    <div className="w-12 h-12 bg-green-500/10 rounded-full flex items-center justify-center mx-auto mb-3">
                      <CheckCircle2 className="text-green-500 w-6 h-6" />
                    </div>
                    <p className="text-xs font-bold text-green-500 mb-1">今日已全部处理</p>
                    <p className="text-[10px] text-[#71717A]">所有逆回购提醒均已标记完成</p>
                  </div>
                )}
              </div>
            </section>

            <section id="xueqiu" className="bg-[#1C1917] rounded-2xl border border-[#292524] p-8 shadow-2xl relative overflow-hidden scroll-mt-32">
              <div className="absolute top-0 right-0 p-8 opacity-[0.03]">
                <BarChart3 className="w-32 h-32" />
              </div>
              <div className="flex items-center gap-3 mb-8">
                <div className="w-10 h-10 rounded-xl bg-orange-500/10 flex items-center justify-center border border-orange-500/20">
                  <BarChart3 className="text-orange-500 w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-lg text-white">雪球财经精选</h2>
                  <p className="text-[10px] font-mono text-[#71717A] uppercase tracking-widest">Xueqiu Finance Top Picks</p>
                </div>
              </div>
              
              <div className="space-y-6">
                {xueqiuArticles.map((article, i) => (
                  <a 
                    key={i} 
                    href={article.link} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="block p-5 bg-[#292524] border border-[#3F3F46] rounded-2xl hover:border-orange-500/30 transition-all group"
                  >
                    <h3 className="text-sm font-bold text-white mb-2 group-hover:text-orange-500 transition-colors">{article.title}</h3>
                    <p className="text-[11px] text-[#A1A1AA] leading-relaxed line-clamp-3">{article.summary}</p>
                    <div className="mt-4 flex items-center justify-end">
                      <span className="text-[10px] font-bold text-orange-500 uppercase tracking-widest">阅读全文 →</span>
                    </div>
                  </a>
                ))}
              </div>
            </section>
          </div>
        </div>
      </>
    )}
  </main>
</div>
  );
}
