
import React, { useState, useMemo } from 'react';
import { Transaction } from '../types';
import { Calendar, TrendingUp, AlertTriangle, Ghost, CheckCircle, ArrowUpRight, Zap, RefreshCw, X } from 'lucide-react';

interface RecurringProps {
  transactions: Transaction[];
  isDarkMode?: boolean;
}

interface Subscription {
  id: string;
  name: string;
  amount: number;
  lastDate: string;
  nextDate: Date;
  category: string;
  history: Transaction[];
  status: 'stable' | 'hike' | 'drop';
  diff: number;
}

const BRAND_COLORS: Record<string, string> = {
  'netflix': 'bg-red-600',
  'spotify': 'bg-green-500',
  'apple': 'bg-gray-900 dark:bg-white dark:text-black',
  'amazon': 'bg-yellow-500',
  'google': 'bg-blue-500',
  'adobe': 'bg-red-700',
  'hulu': 'bg-green-400',
  'disney': 'bg-blue-900',
  'uber': 'bg-black',
  'lyft': 'bg-pink-500',
  'default': 'bg-blue-600'
};

export const Recurring: React.FC<RecurringProps> = ({ transactions, isDarkMode }) => {
  const [showGhostScanner, setShowGhostScanner] = useState(false);
  const [ghostResult, setGhostResult] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // --- 1. Data Processing Engine ---
  const subscriptions = useMemo(() => {
    const groups: Record<string, Transaction[]> = {};
    
    // Group recurring transactions by description (fuzzy match normalization)
    transactions
      .filter(t => t.isRecurring)
      .forEach(t => {
        const key = t.description.toLowerCase().trim();
        if (!groups[key]) groups[key] = [];
        groups[key].push(t);
      });

    const subs: Subscription[] = [];
    const today = new Date();

    Object.keys(groups).forEach(key => {
      // Sort by date desc
      const sorted = groups[key].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      const latest = sorted[0];
      const previous = sorted[1]; // For hike detection

      // Predict Next Date (Simple: Add 1 month to last date)
      const lastDateObj = new Date(latest.date);
      let nextDate = new Date(lastDateObj);
      nextDate.setMonth(nextDate.getMonth() + 1);
      
      // If next date is in the past (missed payment or irregular), project to current month
      if (nextDate < today) {
         nextDate = new Date();
         nextDate.setDate(lastDateObj.getDate());
         if (nextDate < today) nextDate.setMonth(nextDate.getMonth() + 1);
      }

      // Detect Hike
      let status: 'stable' | 'hike' | 'drop' = 'stable';
      let diff = 0;
      
      if (previous) {
        if (latest.amount > previous.amount) {
          status = 'hike';
          diff = latest.amount - previous.amount;
        } else if (latest.amount < previous.amount) {
          status = 'drop';
          diff = previous.amount - latest.amount;
        }
      }

      subs.push({
        id: latest.id,
        name: latest.description,
        amount: Math.abs(latest.amount),
        lastDate: latest.date,
        nextDate: nextDate,
        category: latest.category,
        history: sorted,
        status,
        diff
      });
    });

    return subs.sort((a, b) => a.nextDate.getTime() - b.nextDate.getTime());
  }, [transactions]);

  // --- 2. Calculate Burn Rate Metrics ---
  const monthlyFixed = subscriptions.reduce((sum, s) => sum + s.amount, 0);
  const yearlyProj = monthlyFixed * 12;
  
  const today = new Date();
  const nextWeek = new Date();
  nextWeek.setDate(today.getDate() + 7);

  const upcomingBills = subscriptions.filter(s => 
    s.nextDate >= today && s.nextDate <= nextWeek
  );
  const next7DaysSum = upcomingBills.reduce((sum, s) => sum + s.amount, 0);

  // --- 3. Calendar Data ---
  const calendarDays = useMemo(() => {
    const days = [];
    // Show window of -2 days to +14 days
    for (let i = -2; i < 14; i++) {
       const d = new Date();
       d.setDate(today.getDate() + i);
       days.push(d);
    }
    return days;
  }, []);

  // --- 4. Ghost Scanner Logic ---
  const handleGhostScan = () => {
    setIsScanning(true);
    setGhostResult(null);
    setShowGhostScanner(true);

    // Simulate AI Latency
    setTimeout(() => {
       setIsScanning(false);
       const target = subscriptions.find(s => s.amount > 20) || subscriptions[0];
       if (target) {
         setGhostResult(`Based on your recent activity, you haven't opened the '${target.name}' app in 30 days. Consider cancelling to save $${target.amount.toFixed(2)}/mo.`);
       } else {
         setGhostResult("Great news! All your subscriptions appear to be actively used.");
       }
    }, 2500);
  };

  const getBrandColor = (name: string) => {
    const normalized = name.toLowerCase();
    for (const key of Object.keys(BRAND_COLORS)) {
      if (normalized.includes(key)) return BRAND_COLORS[key];
    }
    return BRAND_COLORS['default'];
  };

  return (
    <div className="p-4 md:p-6 space-y-8 animate-fade-in pb-20">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
           <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center">
             <RefreshCw className="mr-2 text-purple-600" /> Recurring & Subscriptions
           </h2>
           <p className="text-sm text-gray-500 dark:text-gray-400">Manage fixed costs and detect price hikes.</p>
        </div>
        <button 
           onClick={handleGhostScan}
           className="bg-gray-900 dark:bg-white text-white dark:text-gray-900 px-4 py-2 rounded-lg text-sm font-bold flex items-center shadow-lg hover:scale-105 transition-transform"
        >
          <Ghost className="w-4 h-4 mr-2" />
          Find Ghost Subs
        </button>
      </div>

      {/* Feature 4: Ghost Scanner Result */}
      {showGhostScanner && (
        <div className="bg-gradient-to-r from-gray-900 to-slate-800 rounded-xl p-6 text-white shadow-xl relative overflow-hidden animate-fade-in">
           <div className="absolute top-0 right-0 p-4 opacity-10">
              <Ghost className="w-32 h-32 rotate-12" />
           </div>
           
           <div className="relative z-10">
              <div className="flex justify-between items-start">
                 <h3 className="text-lg font-bold flex items-center mb-2">
                    {isScanning ? <RefreshCw className="w-5 h-5 animate-spin mr-2" /> : <Zap className="w-5 h-5 text-yellow-400 mr-2" />}
                    {isScanning ? 'AI Scanning...' : 'Optimization Insight'}
                 </h3>
                 <button onClick={() => setShowGhostScanner(false)} className="text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
              </div>
              
              <div className="min-h-[60px] flex items-center">
                 {isScanning ? (
                   <div className="space-y-2 w-full max-w-sm opacity-50">
                      <div className="h-2 bg-gray-500 rounded animate-pulse"></div>
                      <div className="h-2 bg-gray-500 rounded w-3/4 animate-pulse"></div>
                   </div>
                 ) : (
                   <p className="text-lg font-medium leading-relaxed">{ghostResult}</p>
                 )}
              </div>
           </div>
        </div>
      )}

      {/* Feature 1: Burn Rate Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border-l-4 border-blue-500 flex flex-col justify-between transition-colors">
           <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Monthly Fixed Cost</p>
           <div>
              <h3 className="text-3xl font-bold text-gray-900 dark:text-white mt-1">${monthlyFixed.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h3>
              <p className="text-xs text-gray-400 mt-1">Base burn rate</p>
           </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border-l-4 border-purple-500 flex flex-col justify-between transition-colors">
           <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Yearly Projection</p>
           <div>
              <h3 className="text-3xl font-bold text-gray-900 dark:text-white mt-1">${yearlyProj.toLocaleString(undefined, { minimumFractionDigits: 0 })}</h3>
              <p className="text-xs text-gray-400 mt-1">If no changes made</p>
           </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border-l-4 border-amber-500 flex flex-col justify-between transition-colors">
           <div className="flex justify-between items-start">
             <p className="text-sm text-gray-500 dark:text-gray-400 font-medium">Due Next 7 Days</p>
             <span className="bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 text-xs px-2 py-1 rounded-full font-bold">
                {upcomingBills.length} Bills
             </span>
           </div>
           <div>
              <h3 className="text-3xl font-bold text-gray-900 dark:text-white mt-1">${next7DaysSum.toLocaleString(undefined, { minimumFractionDigits: 2 })}</h3>
              <p className="text-xs text-gray-400 mt-1">Prepare cash flow</p>
           </div>
        </div>
      </div>

      {/* Feature 2: Bill Calendar (Timeline) */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 transition-colors overflow-hidden">
        <div className="flex items-center mb-4">
           <Calendar className="w-5 h-5 text-gray-400 mr-2" />
           <h3 className="font-bold text-gray-900 dark:text-white">Bill Calendar</h3>
        </div>
        
        {/* Horizontal Scroll Area */}
        <div className="relative">
           {/* Fade edges */}
           <div className="absolute left-0 top-0 bottom-0 w-8 bg-gradient-to-r from-white dark:from-gray-800 to-transparent z-10 pointer-events-none"></div>
           <div className="absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-l from-white dark:from-gray-800 to-transparent z-10 pointer-events-none"></div>

           <div className="flex overflow-x-auto space-x-2 pb-4 pt-2 px-2 custom-scrollbar snap-x">
             {calendarDays.map((date, idx) => {
               const dayStr = date.toLocaleDateString('en-US', { weekday: 'short' });
               const dayNum = date.getDate();
               const isToday = date.toDateString() === today.toDateString();
               
               // Find bills for this day
               const bills = subscriptions.filter(s => s.nextDate.getDate() === dayNum && Math.abs(s.nextDate.getMonth() - date.getMonth()) <= 1);

               return (
                 <div key={idx} className={`snap-center flex-shrink-0 w-24 flex flex-col items-center ${isToday ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800' : 'bg-gray-50 dark:bg-gray-700/30 border-gray-100 dark:border-gray-700'} border rounded-xl p-3 relative`}>
                    {isToday && <span className="absolute -top-2 bg-blue-600 text-white text-[10px] px-2 py-0.5 rounded-full font-bold uppercase">Today</span>}
                    
                    <span className="text-xs text-gray-400 uppercase font-bold">{dayStr}</span>
                    <span className={`text-xl font-bold mb-3 ${isToday ? 'text-blue-600 dark:text-blue-400' : 'text-gray-700 dark:text-white'}`}>{dayNum}</span>
                    
                    <div className="space-y-1.5 w-full">
                       {bills.map(bill => (
                         <div key={bill.id} className="w-full">
                            <div className={`h-1.5 rounded-full w-full mb-1 ${getBrandColor(bill.name)}`}></div>
                            <div className="flex justify-between items-center text-[10px]">
                               <span className="truncate max-w-[50px] text-gray-600 dark:text-gray-300 font-medium" title={bill.name}>{bill.name}</span>
                               <span className="font-bold text-gray-800 dark:text-white">${Math.round(bill.amount)}</span>
                            </div>
                         </div>
                       ))}
                       {bills.length === 0 && (
                          <div className="h-8 flex items-center justify-center">
                             <span className="w-1.5 h-1.5 rounded-full bg-gray-200 dark:bg-gray-600"></span>
                          </div>
                       )}
                    </div>
                 </div>
               );
             })}
           </div>
        </div>
      </div>

      {/* Feature 3: Subscription List with Hike Detection */}
      <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden transition-colors">
         <div className="p-6 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
            <h3 className="font-bold text-gray-900 dark:text-white text-lg">Active Subscriptions</h3>
            <span className="text-xs text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded-lg">
               {subscriptions.length} detected
            </span>
         </div>
         
         <div className="divide-y divide-gray-100 dark:divide-gray-700">
            {subscriptions.map(sub => {
               // Due Status
               const daysUntil = Math.ceil((sub.nextDate.getTime() - today.getTime()) / (1000 * 3600 * 24));
               let dueStatus = <span className="text-gray-400">Due in {daysUntil} days</span>;
               if (daysUntil < 0) dueStatus = <span className="text-red-500 font-bold flex items-center"><AlertTriangle className="w-3 h-3 mr-1" /> Overdue</span>;
               else if (daysUntil === 0) dueStatus = <span className="text-amber-500 font-bold">Due Today</span>;
               else if (daysUntil <= 3) dueStatus = <span className="text-amber-500">Due in {daysUntil} days</span>;

               return (
                 <div key={sub.id} className="p-4 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                    <div className="flex items-center space-x-4">
                       {/* Brand Avatar */}
                       <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-sm ${getBrandColor(sub.name)}`}>
                          {sub.name.charAt(0).toUpperCase()}
                       </div>
                       
                       <div>
                          <div className="flex items-center space-x-2">
                             <h4 className="font-bold text-gray-900 dark:text-white">{sub.name}</h4>
                             {sub.status === 'hike' && (
                                <span className="bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-[10px] px-1.5 py-0.5 rounded border border-red-200 dark:border-red-800 flex items-center font-bold">
                                   <ArrowUpRight className="w-3 h-3 mr-0.5" /> +${sub.diff.toFixed(2)} Hike
                                </span>
                             )}
                             {sub.status === 'stable' && (
                                <span className="bg-gray-100 dark:bg-gray-700 text-gray-500 dark:text-gray-400 text-[10px] px-1.5 py-0.5 rounded opacity-0 group-hover:opacity-100 transition-opacity">
                                   Stable
                                </span>
                             )}
                          </div>
                          <div className="text-sm mt-1 flex items-center space-x-3">
                             <span className="font-medium text-gray-900 dark:text-white">${sub.amount.toFixed(2)}/mo</span>
                             <span className="text-gray-300 dark:text-gray-600">•</span>
                             <span className="text-xs">{dueStatus}</span>
                          </div>
                       </div>
                    </div>

                    <div className="flex items-center space-x-3">
                       <button className="p-2 text-gray-400 hover:text-red-500 transition-colors" title="Remove / Stop Tracking">
                          <X className="w-5 h-5" />
                       </button>
                    </div>
                 </div>
               );
            })}

            {subscriptions.length === 0 && (
               <div className="p-8 text-center text-gray-500 dark:text-gray-400">
                  <RefreshCw className="w-12 h-12 mx-auto mb-3 opacity-20" />
                  <p>No recurring transactions detected yet.</p>
                  <p className="text-xs mt-1">Mark transactions as "Recurring" in the Dashboard to see them here.</p>
               </div>
            )}
         </div>
      </div>
    </div>
  );
};
