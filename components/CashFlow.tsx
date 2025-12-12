
import React, { useState, useMemo } from 'react';
import { Account, Transaction, AccountType, TransactionType, CATEGORIES } from '../types';
import { 
  ResponsiveContainer, 
  ComposedChart, 
  Bar, 
  Line, 
  XAxis, 
  YAxis, 
  Tooltip, 
  CartesianGrid, 
  ReferenceLine,
  Cell
} from 'recharts';
import { TrendingUp, Activity, AlertTriangle, CheckCircle, Clock, Info, PlayCircle, History, Sparkles } from 'lucide-react';

interface CashFlowProps {
  accounts: Account[];
  transactions: Transaction[];
  isDarkMode?: boolean;
}

// Helper to classify categories
const FIXED_NEEDS = ['Housing', 'Utilities', 'Debt Payment', 'Health', 'Insurance', 'Education'];
// All others are VARIABLE_WANTS

export const CashFlow: React.FC<CashFlowProps> = ({ accounts, transactions, isDarkMode }) => {
  const [showForecast, setShowForecast] = useState(false);

  // --- 1. Data Processing Engine ---
  
  // A. Calculate Liquid Assets
  const liquidAssets = accounts
    .filter(a => [AccountType.CHECKING, AccountType.SAVINGS, AccountType.CASH, AccountType.INVESTMENT].includes(a.type))
    .reduce((sum, a) => sum + (a.currentBalance || 0), 0);

  // B. Aggregate History (Monthly)
  const monthlyData = useMemo(() => {
    const data = new Map<string, { date: string; income: number; fixed: number; variable: number }>();
    
    // Sort transactions by date asc
    const sortedTxs = [...transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    sortedTxs.forEach(tx => {
       const monthKey = tx.date.slice(0, 7); // YYYY-MM
       if (!data.has(monthKey)) {
         data.set(monthKey, { date: monthKey, income: 0, fixed: 0, variable: 0 });
       }
       const entry = data.get(monthKey)!;
       
       if (tx.type === TransactionType.INCOME) {
         entry.income += tx.amount;
       } else if (tx.type === TransactionType.EXPENSE) {
         if (FIXED_NEEDS.includes(tx.category)) {
           entry.fixed += tx.amount;
         } else {
           entry.variable += tx.amount;
         }
       }
    });
    
    // Take last 6 months for history
    return Array.from(data.values()).slice(-6);
  }, [transactions]);

  // C. Calculate Averages (for Forecast)
  const averages = useMemo(() => {
    const last3 = monthlyData.slice(-3);
    if (last3.length === 0) return { income: 0, fixed: 0, variable: 0 };
    
    const sums = last3.reduce((acc, curr) => ({
       income: acc.income + curr.income,
       fixed: acc.fixed + curr.fixed,
       variable: acc.variable + curr.variable
    }), { income: 0, fixed: 0, variable: 0 });
    
    return {
       income: sums.income / last3.length,
       fixed: sums.fixed / last3.length,
       variable: sums.variable / last3.length
    };
  }, [monthlyData]);

  // D. Find Top Expense Categories (Last 3 Months) for Insights
  const topCategories = useMemo(() => {
    const cutoffDate = new Date();
    cutoffDate.setMonth(cutoffDate.getMonth() - 3);
    
    const catTotals: Record<string, number> = {};
    
    transactions.forEach(t => {
      if (t.type === TransactionType.EXPENSE && new Date(t.date) >= cutoffDate) {
         catTotals[t.category] = (catTotals[t.category] || 0) + t.amount;
      }
    });

    return Object.entries(catTotals)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 2)
      .map(([name]) => name);
  }, [transactions]);

  // E. Build Chart Data (History + Forecast)
  const chartData = useMemo(() => {
    const history = monthlyData.map(d => {
       const totalExpenses = d.fixed + d.variable;
       const savings = Math.max(0, d.income - totalExpenses);
       // If deficit, we don't show negative savings bar, we just show expenses > income line
       return {
         ...d,
         savings,
         totalExpenses,
         isForecast: false,
         net: d.income - totalExpenses
       };
    });

    if (!showForecast) return history;

    // Generate 3 future months
    const forecast = [];
    let lastDate = new Date(history[history.length - 1]?.date || new Date());
    
    for (let i = 1; i <= 3; i++) {
       lastDate.setMonth(lastDate.getMonth() + 1);
       const dateStr = lastDate.toISOString().slice(0, 7);
       const savings = Math.max(0, averages.income - (averages.fixed + averages.variable));
       forecast.push({
         date: dateStr,
         income: averages.income,
         fixed: averages.fixed,
         variable: averages.variable,
         savings: savings,
         totalExpenses: averages.fixed + averages.variable,
         isForecast: true,
         net: averages.income - (averages.fixed + averages.variable)
       });
    }

    return [...history, ...forecast];
  }, [monthlyData, showForecast, averages]);

  // --- 2. Metrics & Insights Logic ---
  
  const currentNetFlow = averages.income - (averages.fixed + averages.variable);
  const totalAvgSpend = averages.fixed + averages.variable;
  const fixedRatio = averages.income > 0 ? (averages.fixed / averages.income) * 100 : 0;
  const variableRatio = averages.income > 0 ? (averages.variable / averages.income) * 100 : 0;
  const savingsRate = averages.income > 0 ? (currentNetFlow / averages.income) * 100 : 0;
  
  // Survival Gauge Logic
  const getSurvivalStats = () => {
    if (currentNetFlow < 0) {
      // Burn Rate Mode
      const burnRate = Math.abs(currentNetFlow);
      const monthsLeft = burnRate > 0 ? liquidAssets / burnRate : 0;
      return {
        type: 'burn',
        title: 'Runway Alert',
        value: `${monthsLeft.toFixed(1)} Months`,
        desc: 'Time until liquid cash is depleted at current spending.',
        color: 'text-red-500',
        bg: 'bg-red-50 dark:bg-red-900/20'
      };
    } else {
      // Growth Mode
      const targetEmergency = (averages.fixed + averages.variable) * 6;
      const progress = Math.min((liquidAssets / targetEmergency) * 100, 100);
      const toSave = Math.max(0, targetEmergency - liquidAssets);
      const monthsToFreedom = currentNetFlow > 0 ? toSave / currentNetFlow : 0;
      
      return {
         type: 'growth',
         title: 'Freedom Clock',
         value: progress >= 100 ? 'Secure' : `${monthsToFreedom.toFixed(1)} Months`,
         desc: 'Until you have a fully funded 6-month emergency fund.',
         color: 'text-emerald-500',
         bg: 'bg-emerald-50 dark:bg-emerald-900/20'
      };
    }
  };
  
  const survival = getSurvivalStats();

  // Dynamic Insight Text Generator
  const getDynamicInsight = () => {
     const msgs = [];
     const topCatsText = topCategories.length > 0 ? `(${topCategories.join(', ')})` : '';

     // 1. Analyze Cash Flow Direction
     if (currentNetFlow < 0) {
        msgs.push(`You are currently spending $${Math.abs(currentNetFlow).toLocaleString()} more than you earn each month.`);
        
        if (variableRatio > fixedRatio) {
           msgs.push(`Your discretionary spending is high ${topCatsText}. This is good news: it's easier to cut "Wants" than "Needs".`);
        } else {
           msgs.push("Your fixed bills (Needs) are consuming your income. Consider negotiating recurring bills or subscriptions.");
        }
     } else {
        msgs.push(`Great job! You are cash flow positive by $${Math.round(currentNetFlow).toLocaleString()}/mo.`);
        
        if (savingsRate < 10) {
           msgs.push("However, your savings rate is low (<10%). Try to widen the gap between income and expenses.");
        } else if (savingsRate > 20) {
           msgs.push("You have an excellent savings rate (>20%). You are building wealth rapidly.");
        }
     }

     // 2. Analyze Liquidity / Safety
     const monthsOfLiquidity = totalAvgSpend > 0 ? liquidAssets / totalAvgSpend : 0;
     if (monthsOfLiquidity < 1) {
        msgs.push("CRITICAL: Your liquid cash covers less than 1 month of expenses. Stop investing and focus solely on building an emergency fund.");
     } else if (monthsOfLiquidity > 6 && currentNetFlow > 0) {
        msgs.push("Your emergency fund is fully funded. You can likely afford to invest your monthly surplus more aggressively.");
     }

     // 3. Analyze Fixed Cost Structure
     if (fixedRatio > 60) {
        msgs.push("Your fixed costs are risky (>60% of income). If income drops, you have little flexibility.");
     }

     return msgs.join(" ");
  };

  const insightText = getDynamicInsight();

  // --- Styling Constants ---
  const tooltipStyle = {
    backgroundColor: isDarkMode ? '#1F2937' : '#FFFFFF',
    borderColor: isDarkMode ? '#374151' : '#E5E7EB',
    color: isDarkMode ? '#F3F4F6' : '#111827',
    borderRadius: '12px',
    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)'
  };

  return (
    <div className="p-4 md:p-6 space-y-8 animate-fade-in pb-12">
      
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
           <h2 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center">
             <TrendingUp className="mr-2 text-blue-600" /> Cash Flow & Forecasting
           </h2>
           <p className="text-gray-500 dark:text-gray-400 text-sm">Analyze your spending flow and project future health.</p>
        </div>
        
        {/* Toggle Forecast */}
        <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
           <button 
             onClick={() => setShowForecast(false)}
             className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center ${!showForecast ? 'bg-white dark:bg-gray-600 text-gray-900 dark:text-white shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
           >
             <History className="w-4 h-4 mr-2" /> History
           </button>
           <button 
             onClick={() => setShowForecast(true)}
             className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center ${showForecast ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400'}`}
           >
             <PlayCircle className="w-4 h-4 mr-2" /> Simulator
           </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
         
         {/* 1. Survival Gauge */}
         <div className={`lg:col-span-1 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 transition-colors flex flex-col justify-center ${survival.bg}`}>
            <div className="flex items-center space-x-2 mb-4">
               {survival.type === 'burn' ? <AlertTriangle className="text-red-500 w-6 h-6" /> : <Clock className="text-emerald-500 w-6 h-6" />}
               <h3 className="font-bold text-gray-800 dark:text-white text-lg">{survival.title}</h3>
            </div>
            
            <div className="text-4xl font-extrabold text-gray-900 dark:text-white mb-2">
               {survival.value}
            </div>
            <p className="text-sm text-gray-600 dark:text-gray-300 font-medium">
               {survival.desc}
            </p>
            
            <div className="mt-6 pt-4 border-t border-gray-200 dark:border-gray-600/50">
               <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                  <span>Avg Monthly Net Flow</span>
                  <span className={currentNetFlow >= 0 ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-red-600 dark:text-red-400 font-bold'}>
                     {currentNetFlow >= 0 ? '+' : ''}${Math.round(currentNetFlow).toLocaleString()}
                  </span>
               </div>
            </div>
         </div>

         {/* 2. Smart Insights */}
         <div className="lg:col-span-2 bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 transition-colors flex flex-col justify-center">
             <div className="flex items-start gap-4">
                <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-full shrink-0">
                   <Sparkles className="w-6 h-6 text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                   <h3 className="font-bold text-gray-900 dark:text-white text-lg mb-2">AI Spending Analysis</h3>
                   <p className="text-gray-600 dark:text-gray-300 leading-relaxed text-sm">
                      {insightText}
                   </p>
                   
                   <div className="mt-4 flex gap-2">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                         Needs: {fixedRatio.toFixed(0)}%
                      </span>
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200">
                         Wants: {variableRatio.toFixed(0)}%
                      </span>
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${savingsRate >= 20 ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200' : 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200'}`}>
                         Savings: {savingsRate.toFixed(0)}%
                      </span>
                   </div>
                </div>
             </div>
         </div>
      </div>

      {/* 3. The Money Waterfall Chart */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 transition-colors">
         <div className="mb-6 flex justify-between items-end">
             <div>
                <h3 className="text-lg font-bold text-gray-900 dark:text-white">Flow Visualization</h3>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                   Stacked: <span className="text-slate-500 font-bold">Needs</span> vs <span className="text-rose-500 font-bold">Wants</span> vs <span className="text-emerald-500 font-bold">Savings</span>
                </p>
             </div>
             {showForecast && (
                <span className="text-xs bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2 py-1 rounded">
                   Dashed bars are projected
                </span>
             )}
         </div>

         <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
               <ComposedChart data={chartData} margin={{ top: 20, right: 0, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode ? '#374151' : '#E5E7EB'} />
                  <XAxis 
                    dataKey="date" 
                    tick={{ fill: isDarkMode ? '#9CA3AF' : '#6B7280', fontSize: 12 }} 
                    axisLine={false} 
                    tickLine={false} 
                  />
                  <YAxis 
                    tick={{ fill: isDarkMode ? '#9CA3AF' : '#6B7280', fontSize: 12 }} 
                    axisLine={false} 
                    tickLine={false}
                    tickFormatter={(val) => `$${val/1000}k`}
                  />
                  <Tooltip 
                     cursor={{ fill: isDarkMode ? '#374151' : '#F3F4F6', opacity: 0.4 }}
                     contentStyle={tooltipStyle}
                     formatter={(value: number, name: string) => [
                        `$${value.toLocaleString()}`, 
                        name === 'fixed' ? 'Needs (Fixed)' : name === 'variable' ? 'Wants (Variable)' : name === 'savings' ? 'Net Savings' : name
                     ]}
                     labelStyle={{ color: isDarkMode ? '#fff' : '#000', fontWeight: 'bold', marginBottom: '8px' }}
                  />
                  
                  {/* Needs (Base Layer) - Slate */}
                  <Bar dataKey="fixed" stackId="a" fill="#475569" barSize={40}>
                     {chartData.map((entry, index) => (
                        <Cell key={`cell-fixed-${index}`} fillOpacity={entry.isForecast ? 0.4 : 1} strokeDasharray={entry.isForecast ? "4 4" : ""} stroke={entry.isForecast ? "#475569" : "none"} />
                     ))}
                  </Bar>
                  
                  {/* Wants (Middle Layer) - Rose */}
                  <Bar dataKey="variable" stackId="a" fill="#f43f5e">
                     {chartData.map((entry, index) => (
                        <Cell key={`cell-var-${index}`} fillOpacity={entry.isForecast ? 0.4 : 1} strokeDasharray={entry.isForecast ? "4 4" : ""} stroke={entry.isForecast ? "#f43f5e" : "none"} />
                     ))}
                  </Bar>
                  
                  {/* Savings (Top Layer) - Emerald */}
                  <Bar dataKey="savings" stackId="a" fill="#10b981">
                     {chartData.map((entry, index) => (
                        <Cell key={`cell-save-${index}`} fillOpacity={entry.isForecast ? 0.4 : 1} strokeDasharray={entry.isForecast ? "4 4" : ""} stroke={entry.isForecast ? "#10b981" : "none"} />
                     ))}
                  </Bar>

                  {/* Income Reference Line */}
                  <Line 
                     type="monotone" 
                     dataKey="income" 
                     stroke={isDarkMode ? "#60a5fa" : "#2563eb"} 
                     strokeWidth={2} 
                     dot={{ r: 3, fill: isDarkMode ? "#60a5fa" : "#2563eb" }}
                     strokeDasharray="5 5"
                     name="Total Income"
                  />
               </ComposedChart>
            </ResponsiveContainer>
         </div>
      </div>
    </div>
  );
};
