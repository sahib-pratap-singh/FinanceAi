
import React, { useState, useMemo, useRef, useEffect } from 'react';
import { Account, Transaction, Goal, AccountType, TransactionType } from '../types';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Target, Car, Home, Palmtree, Plus, Trash2, TrendingUp, AlertTriangle, CheckCircle, Calculator, Camera, Scan, X, ShoppingBag, Search, Loader2 } from 'lucide-react';
import { addGoal, deleteGoal } from '../services/storage';
import { useAuth } from '../contexts/AuthContext';
import { analyzePurchaseIntent, PurchaseAnalysis } from '../services/geminiService';

interface GoalsPlannerProps {
  accounts: Account[];
  transactions: Transaction[];
  goals: Goal[];
  isDarkMode?: boolean;
}

export const GoalsPlanner: React.FC<GoalsPlannerProps> = ({ accounts, transactions, goals, isDarkMode }) => {
  const { currentUser } = useAuth();
  const [showModal, setShowModal] = useState(false);
  
  // --- Scanner / Impulse Detector State ---
  const [showScanner, setShowScanner] = useState(false);
  const [scannerStep, setScannerStep] = useState<'capture' | 'analyzing' | 'result'>('capture');
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<PurchaseAnalysis | null>(null);
  const [simulatedDeal, setSimulatedDeal] = useState<string | null>(null);
  
  // Camera State
  const videoRef = useRef<HTMLVideoElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // --- Feasibility Engine (Mock AI) ---
  // 1. Calculate Average Monthly Surplus (Income - Expense) over last 3 months
  const monthlySurplus = useMemo(() => {
    const now = new Date();
    const threeMonthsAgo = new Date();
    threeMonthsAgo.setMonth(now.getMonth() - 3);
    
    const recentTxs = transactions.filter(t => new Date(t.date) >= threeMonthsAgo);
    const income = recentTxs.filter(t => t.type === TransactionType.INCOME).reduce((sum, t) => sum + t.amount, 0);
    const expense = recentTxs.filter(t => t.type === TransactionType.EXPENSE).reduce((sum, t) => sum + t.amount, 0);
    
    // Average over 3 months
    const avg = (income - expense) / 3;
    return avg > 0 ? avg : 0; // Floor at 0 for conservative estimates
  }, [transactions]);

  // 2. Simulator State
  const [simulatedMonthlySavings, setSimulatedMonthlySavings] = useState(Math.floor(monthlySurplus) || 500);

  // --- Wealth Simulator Logic ---
  const simulationData = useMemo(() => {
    const currentLiquidAssets = accounts
      .filter(a => [AccountType.CHECKING, AccountType.SAVINGS, AccountType.INVESTMENT, AccountType.CASH].includes(a.type))
      .reduce((sum, a) => sum + (a.currentBalance || 0), 0);

    const annualRate = 0.07; // 7% standard market return
    const monthlyRate = annualRate / 12;
    const years = 10;
    const data = [];
    const currentYear = new Date().getFullYear();

    for (let i = 0; i <= years; i++) {
      const months = i * 12;
      // Future Value of Series (Contributions) + Future Value of Lump Sum (Current Assets)
      const fvSeries = simulatedMonthlySavings * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate);
      const fvLumpSum = currentLiquidAssets * Math.pow(1 + monthlyRate, months);
      
      data.push({
        year: currentYear + i,
        amount: Math.round(fvSeries + fvLumpSum)
      });
    }
    return data;
  }, [accounts, simulatedMonthlySavings]);

  const finalProjectedAmount = simulationData[simulationData.length - 1].amount;

  // --- Add Goal Form State ---
  const [newGoal, setNewGoal] = useState<Partial<Goal>>({
    name: '',
    targetAmount: 0,
    currentAmount: 0,
    targetDate: '',
    icon: 'target'
  });

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !newGoal.name || !newGoal.targetAmount || !newGoal.targetDate) return;
    
    await addGoal(currentUser.uid, {
      name: newGoal.name!,
      targetAmount: Number(newGoal.targetAmount),
      currentAmount: Number(newGoal.currentAmount || 0),
      targetDate: newGoal.targetDate!,
      icon: newGoal.icon || 'target',
      monthlyContribution: 0 // Will be calculated dynamically
    });
    
    setShowModal(false);
    setNewGoal({ name: '', targetAmount: 0, currentAmount: 0, targetDate: '', icon: 'target' });
  };

  const handleDelete = async (id: string) => {
    if(window.confirm("Remove this goal?")) await deleteGoal(id);
  };

  const getIcon = (type: string) => {
    switch(type) {
      case 'car': return <Car className="w-6 h-6 text-blue-500" />;
      case 'home': return <Home className="w-6 h-6 text-emerald-500" />;
      case 'vacation': return <Palmtree className="w-6 h-6 text-amber-500" />;
      default: return <Target className="w-6 h-6 text-purple-500" />;
    }
  };

  // --- Impulse Scanner Logic ---
  
  // Camera Lifecycle
  useEffect(() => {
    if (showScanner && scannerStep === 'capture' && !capturedImage) {
      startCamera();
    } else {
      stopCamera();
    }
    // Cleanup on unmount
    return () => stopCamera();
  }, [showScanner, scannerStep, capturedImage]);

  // Sync stream to video element
  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { facingMode: 'environment' } 
      });
      setStream(mediaStream);
    } catch (err) {
      console.error("Camera access error:", err);
      setCameraError("Camera access denied. Please allow camera permissions.");
    }
  };

  const stopCamera = () => {
    if (stream) {
      stream.getTracks().forEach(track => track.stop());
      setStream(null);
    }
  };

  const takePhoto = () => {
    if (videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0);
        const dataUrl = canvas.toDataURL('image/jpeg');
        setCapturedImage(dataUrl);
        // This state change triggers the useEffect to stopCamera
        setScannerStep('analyzing');
        performAnalysis(dataUrl, 'image/jpeg');
      }
    }
  };

  const performAnalysis = async (base64Url: string, mimeType: string) => {
    const base64Data = base64Url.split(',')[1];
    
    // Find the most "at risk" or primary goal
    const primaryGoal = goals[0]; // Simplification: Take first goal
    const goalName = primaryGoal ? primaryGoal.name : "Financial Freedom";
    
    // Calculate daily savings capacity
    const dailySavings = monthlySurplus > 0 ? monthlySurplus / 30 : 10; // Default to $10/day if no surplus data

    const result = await analyzePurchaseIntent(base64Data, mimeType, {
      freeCash: Math.floor(monthlySurplus),
      topGoalName: goalName,
      dailySavings: dailySavings
    });

    setAnalysisResult(result);
    setScannerStep('result');
  };

  const simulateDealSearch = () => {
    setSimulatedDeal("Searching...");
    setTimeout(() => {
      if (analysisResult) {
        const lowerPrice = (analysisResult.estimatedPrice * 0.85).toFixed(2);
        setSimulatedDeal(`Found a better deal online for $${lowerPrice}! (-15%)`);
      }
    }, 1500);
  };

  const resetScanner = () => {
    setShowScanner(false);
    setScannerStep('capture');
    setCapturedImage(null);
    setAnalysisResult(null);
    setSimulatedDeal(null);
    stopCamera();
  };

  return (
    <div className="p-4 md:p-6 space-y-8 animate-fade-in pb-20">
      
      <div className="flex justify-between items-center">
         <div>
            <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Smart Goals & Forecasting</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400">Plan your future with AI-assisted projections</p>
         </div>
         <div className="flex space-x-2">
            <button 
              onClick={() => setShowScanner(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center transition-colors shadow-sm"
            >
              <Scan className="w-4 h-4 mr-2" /> Scan Item
            </button>
            <button 
              onClick={() => setShowModal(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4 mr-2" /> New Goal
            </button>
         </div>
      </div>

      {/* --- Impulse Scanner Modal --- */}
      {showScanner && (
        <div className="fixed inset-0 z-50 bg-black flex flex-col animate-fade-in">
          
          {/* Header Controls */}
          <div className="absolute top-0 left-0 right-0 p-4 z-20 flex justify-between items-center bg-gradient-to-b from-black/80 to-transparent">
             <div className="flex items-center text-white">
                <Scan className="w-5 h-5 mr-2 text-blue-400" />
                <span className="font-bold tracking-wide">Impulse Check</span>
             </div>
             <button onClick={resetScanner} className="p-2 bg-white/20 hover:bg-white/30 rounded-full text-white backdrop-blur-md">
                <X className="w-6 h-6" />
             </button>
          </div>

          {/* Main Viewport */}
          <div className="flex-1 relative flex items-center justify-center bg-gray-900 overflow-hidden">
             
             {/* Captured Image OR Live Camera */}
             {capturedImage ? (
                <img src={capturedImage} alt="Scan" className="w-full h-full object-cover opacity-80" />
             ) : (
                <div className="w-full h-full relative bg-black flex items-center justify-center">
                   {cameraError ? (
                      <div className="text-center p-6 text-white max-w-xs">
                        <AlertTriangle className="w-12 h-12 text-red-500 mx-auto mb-4" />
                        <p className="mb-4">{cameraError}</p>
                        <button onClick={startCamera} className="bg-white/20 px-4 py-2 rounded-lg hover:bg-white/30 transition-colors">Retry Camera</button>
                      </div>
                   ) : (
                      <video 
                        ref={videoRef} 
                        autoPlay 
                        playsInline 
                        muted 
                        className="w-full h-full object-cover"
                      />
                   )}
                </div>
             )}

             {/* Scanning Animation Layer */}
             {(scannerStep === 'analyzing' || (scannerStep === 'capture' && !capturedImage && !cameraError)) && (
               <div className="absolute inset-0 pointer-events-none">
                  {/* Reticle */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-64 h-64 border border-white/30 rounded-lg">
                      <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-blue-500"></div>
                      <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-blue-500"></div>
                      <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-blue-500"></div>
                      <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-blue-500"></div>
                      
                      {/* Scanning Line */}
                      {scannerStep === 'analyzing' && (
                        <div className="absolute left-0 right-0 h-0.5 bg-blue-500 shadow-[0_0_10px_rgba(59,130,246,0.8)] animate-[scan_2s_ease-in-out_infinite]"></div>
                      )}
                  </div>
                  {scannerStep === 'analyzing' && (
                     <div className="absolute top-2/3 left-0 right-0 text-center text-blue-400 font-mono text-sm animate-pulse">
                        <Loader2 className="w-4 h-4 inline mr-2 animate-spin" />
                        ANALYZING FINANCIAL IMPACT...
                     </div>
                  )}
                  {scannerStep === 'capture' && !cameraError && (
                     <div className="absolute top-2/3 left-0 right-0 text-center text-white/70 font-medium text-sm">
                        Position product in frame
                     </div>
                  )}
               </div>
             )}
             
             {/* Capture Button */}
             {scannerStep === 'capture' && !cameraError && (
               <div className="absolute bottom-12 left-0 right-0 flex justify-center z-20">
                  <button 
                    onClick={takePhoto}
                    className="w-16 h-16 rounded-full border-4 border-white flex items-center justify-center bg-white/10 hover:bg-white/30 backdrop-blur-sm transition-all active:scale-95"
                    aria-label="Capture Photo"
                  >
                     <div className="w-12 h-12 bg-white rounded-full shadow-lg"></div>
                  </button>
               </div>
             )}

             {/* RESULT CARD OVERLAY */}
             {scannerStep === 'result' && analysisResult && (
               <div className="absolute bottom-0 left-0 right-0 p-4 z-30 animate-slide-up">
                  <div className="bg-white/90 dark:bg-gray-800/90 backdrop-blur-xl border border-white/20 rounded-3xl p-6 shadow-2xl text-center">
                     
                     {/* Verdict Badge */}
                     <div className="absolute -top-6 left-1/2 -translate-x-1/2">
                        {analysisResult.verdict === 'STOP' && (
                          <div className="bg-red-600 text-white px-6 py-2 rounded-full font-black text-xl shadow-lg border-4 border-white dark:border-gray-900 tracking-wider">
                             STOP
                          </div>
                        )}
                        {analysisResult.verdict === 'CAUTION' && (
                          <div className="bg-amber-400 text-black px-6 py-2 rounded-full font-black text-xl shadow-lg border-4 border-white dark:border-gray-900 tracking-wider">
                             CAUTION
                          </div>
                        )}
                        {analysisResult.verdict === 'GO' && (
                          <div className="bg-emerald-500 text-white px-6 py-2 rounded-full font-black text-xl shadow-lg border-4 border-white dark:border-gray-900 tracking-wider">
                             GO FOR IT
                          </div>
                        )}
                     </div>

                     <div className="mt-6">
                        <h3 className="text-xl font-bold text-gray-900 dark:text-white flex items-center justify-center">
                           <ShoppingBag className="w-5 h-5 mr-2 text-gray-500" />
                           {analysisResult.item}
                        </h3>
                        <p className="text-gray-500 dark:text-gray-400 text-sm mb-4">Est. Price: <span className="font-bold text-gray-800 dark:text-gray-200">${analysisResult.estimatedPrice}</span></p>
                        
                        <div className="bg-gray-100 dark:bg-gray-700/50 rounded-xl p-4 mb-4 text-left">
                           <p className="text-sm font-semibold text-gray-800 dark:text-gray-200 mb-1 flex items-start">
                              <Target className="w-4 h-4 mr-2 mt-0.5 text-blue-500 shrink-0" />
                              {analysisResult.impactOnGoal}
                           </p>
                           <p className="text-xs text-gray-500 dark:text-gray-400 ml-6">
                              "{analysisResult.advice}"
                           </p>
                        </div>

                        {simulatedDeal ? (
                           <div className="bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-300 p-3 rounded-lg text-sm font-bold animate-fade-in border border-green-200 dark:border-green-800">
                              {simulatedDeal}
                           </div>
                        ) : (
                           <button 
                             onClick={simulateDealSearch}
                             className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold transition-colors flex items-center justify-center"
                           >
                              <Search className="w-4 h-4 mr-2" /> Find Better Deal?
                           </button>
                        )}
                     </div>
                  </div>
               </div>
             )}

          </div>
          <style>{`
            @keyframes scan {
              0% { top: 0%; opacity: 0; }
              10% { opacity: 1; }
              90% { top: 100%; opacity: 1; }
              100% { top: 100%; opacity: 0; }
            }
            @keyframes slide-up {
              from { transform: translateY(100%); opacity: 0; }
              to { transform: translateY(0); opacity: 1; }
            }
            .animate-slide-up {
               animation: slide-up 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards;
            }
          `}</style>
        </div>
      )}

      {/* --- Feature 1: Wealth Forecaster --- */}
      <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 transition-colors">
        <div className="flex flex-col md:flex-row justify-between items-start mb-6 gap-6">
           <div>
             <h3 className="text-lg font-bold text-gray-900 dark:text-white flex items-center">
                <TrendingUp className="w-5 h-5 mr-2 text-emerald-500" /> 10-Year Wealth Simulator
             </h3>
             <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 max-w-md">
               Based on a 7% annual return. Adjust your monthly contribution to see how your wealth grows.
             </p>
           </div>
           <div className="text-right">
              <p className="text-sm text-gray-500 dark:text-gray-400">Projected Wealth in 2035</p>
              <h2 className="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
                ${finalProjectedAmount.toLocaleString()}
              </h2>
           </div>
        </div>

        {/* Chart */}
        <div className="h-64 w-full mb-6">
           <ResponsiveContainer width="100%" height="100%">
             <AreaChart data={simulationData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
               <defs>
                 <linearGradient id="colorWealth" x1="0" y1="0" x2="0" y2="1">
                   <stop offset="5%" stopColor="#10B981" stopOpacity={0.3}/>
                   <stop offset="95%" stopColor="#10B981" stopOpacity={0}/>
                 </linearGradient>
               </defs>
               <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode ? '#374151' : '#E5E7EB'} />
               <XAxis dataKey="year" axisLine={false} tickLine={false} tick={{fill: isDarkMode ? '#9CA3AF' : '#9CA3AF'}} />
               <YAxis axisLine={false} tickLine={false} tick={{fill: isDarkMode ? '#9CA3AF' : '#9CA3AF'}} tickFormatter={(val) => `$${val/1000}k`} />
               <Tooltip 
                 contentStyle={{ 
                   backgroundColor: isDarkMode ? '#1F2937' : '#FFFFFF', 
                   border: 'none', 
                   borderRadius: '8px', 
                   color: isDarkMode ? '#FFFFFF' : '#000000',
                   boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)'
                 }}
                 itemStyle={{ color: '#10B981' }}
                 formatter={(value: number) => [`$${value.toLocaleString()}`, 'Projected Wealth']}
               />
               <Area type="monotone" dataKey="amount" stroke="#10B981" strokeWidth={3} fillOpacity={1} fill="url(#colorWealth)" />
             </AreaChart>
           </ResponsiveContainer>
        </div>

        {/* Interactive Slider */}
        <div className="bg-gray-50 dark:bg-gray-700/30 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
           <div className="flex justify-between text-sm mb-2">
              <span className="font-medium text-gray-700 dark:text-gray-300">Monthly Contribution Simulation</span>
              <span className="font-bold text-blue-600 dark:text-blue-400">${simulatedMonthlySavings.toLocaleString()} / mo</span>
           </div>
           <input 
             type="range" 
             min="0" 
             max={monthlySurplus * 3 || 5000} 
             step="50"
             value={simulatedMonthlySavings}
             onChange={(e) => setSimulatedMonthlySavings(parseInt(e.target.value))}
             className="w-full h-2 bg-gray-200 dark:bg-gray-600 rounded-lg appearance-none cursor-pointer accent-blue-600"
           />
           <div className="mt-2 text-xs text-gray-500 dark:text-gray-400 flex justify-between">
              <span>Current Free Cash Flow: ~${Math.round(monthlySurplus).toLocaleString()}</span>
              <span>Goal: Financial Freedom</span>
           </div>
        </div>
      </div>

      {/* --- Feature 2: Active Goals Grid --- */}
      <h3 className="text-xl font-bold text-gray-900 dark:text-white pt-4">Your Goals</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
         {goals.map(goal => {
            const percentage = Math.min((goal.currentAmount / goal.targetAmount) * 100, 100);
            const remaining = goal.targetAmount - goal.currentAmount;
            
            // Time calc
            const today = new Date();
            const target = new Date(goal.targetDate);
            const monthsLeft = (target.getFullYear() - today.getFullYear()) * 12 + (target.getMonth() - today.getMonth());
            const safeMonths = monthsLeft > 0 ? monthsLeft : 1;
            
            // Required Savings
            const requiredMonthly = remaining / safeMonths;
            
            // Feasibility Check (Simulated AI)
            const isFeasible = monthlySurplus > requiredMonthly;
            const feasibilityColor = isFeasible ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-900/20' : 'text-amber-600 bg-amber-50 dark:bg-amber-900/20';
            const feasibilityIcon = isFeasible ? <CheckCircle className="w-4 h-4 mr-1" /> : <AlertTriangle className="w-4 h-4 mr-1" />;
            const feasibilityText = isFeasible ? "On Track" : "Action Needed";

            return (
              <div key={goal.id} className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 relative flex flex-col justify-between transition-colors group">
                 <button 
                   onClick={() => handleDelete(goal.id)} 
                   className="absolute top-4 right-4 text-gray-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                 >
                   <Trash2 className="w-4 h-4" />
                 </button>

                 <div>
                   <div className="flex items-start justify-between mb-4">
                      <div className="bg-gray-50 dark:bg-gray-700 p-3 rounded-xl">
                        {getIcon(goal.icon || 'target')}
                      </div>
                      <div className={`px-2 py-1 rounded-full text-xs font-medium flex items-center ${feasibilityColor}`}>
                         {feasibilityIcon} {feasibilityText}
                      </div>
                   </div>

                   <h4 className="text-lg font-bold text-gray-900 dark:text-white mb-1">{goal.name}</h4>
                   <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                     Target: {new Date(goal.targetDate).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
                   </p>

                   {/* Progress */}
                   <div className="flex justify-between text-sm mb-1">
                      <span className="font-semibold text-gray-700 dark:text-gray-200">${goal.currentAmount.toLocaleString()}</span>
                      <span className="text-gray-400">${goal.targetAmount.toLocaleString()}</span>
                   </div>
                   <div className="h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden mb-4">
                      <div className="h-full bg-blue-600 rounded-full transition-all duration-500" style={{ width: `${percentage}%` }}></div>
                   </div>
                 </div>

                 {/* Gemini / Feasibility Insight */}
                 <div className="bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3 border border-gray-100 dark:border-gray-700 mt-2">
                    <div className="flex items-start space-x-2">
                       <Calculator className="w-4 h-4 text-gray-400 mt-0.5" />
                       <div className="text-xs">
                          {remaining > 0 ? (
                            <>
                              <span className="text-gray-500 dark:text-gray-400 block mb-1">Required to hit target:</span>
                              <span className={`font-bold ${isFeasible ? 'text-gray-800 dark:text-white' : 'text-amber-600 dark:text-amber-400'}`}>
                                ${Math.ceil(requiredMonthly).toLocaleString()} / month
                              </span>
                              {!isFeasible && (
                                <p className="text-amber-600 dark:text-amber-400 mt-1">
                                  ⚠️ Exceeds avg surplus (${Math.round(monthlySurplus)})
                                </p>
                              )}
                            </>
                          ) : (
                            <span className="text-emerald-600 font-bold">Goal Completed! 🎉</span>
                          )}
                       </div>
                    </div>
                 </div>
              </div>
            );
         })}
         
         {/* Add New Placeholder */}
         <button 
           onClick={() => setShowModal(true)}
           className="border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl p-6 flex flex-col items-center justify-center text-gray-400 hover:text-blue-500 hover:border-blue-200 dark:hover:border-blue-800 hover:bg-blue-50 dark:hover:bg-blue-900/10 transition-all min-h-[300px]"
         >
            <div className="w-12 h-12 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center mb-3">
              <Plus className="w-6 h-6" />
            </div>
            <span className="font-medium">Create New Goal</span>
         </button>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
           <div className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-md p-6 shadow-2xl transition-colors border border-gray-100 dark:border-gray-700">
              <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-4">Add Financial Goal</h3>
              <form onSubmit={handleAddGoal} className="space-y-4">
                 <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Goal Name</label>
                    <input 
                      type="text" required 
                      className="w-full p-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="e.g. Tesla Model 3"
                      value={newGoal.name}
                      onChange={e => setNewGoal({...newGoal, name: e.target.value})}
                    />
                 </div>
                 <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Target Amount</label>
                      <input 
                        type="number" required 
                        className="w-full p-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="35000"
                        value={newGoal.targetAmount || ''}
                        onChange={e => setNewGoal({...newGoal, targetAmount: parseFloat(e.target.value)})}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Saved So Far</label>
                      <input 
                        type="number" 
                        className="w-full p-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="0"
                        value={newGoal.currentAmount || ''}
                        onChange={e => setNewGoal({...newGoal, currentAmount: parseFloat(e.target.value)})}
                      />
                    </div>
                 </div>
                 <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Target Date</label>
                    <input 
                      type="date" required 
                      className="w-full p-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                      value={newGoal.targetDate}
                      onChange={e => setNewGoal({...newGoal, targetDate: e.target.value})}
                    />
                 </div>
                 <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Icon Type</label>
                    <div className="flex space-x-4">
                       {['target', 'car', 'home', 'vacation'].map(icon => (
                         <button 
                           key={icon} type="button"
                           onClick={() => setNewGoal({...newGoal, icon})}
                           className={`p-3 rounded-lg border ${newGoal.icon === icon ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30 ring-1 ring-blue-500' : 'border-gray-200 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700'}`}
                         >
                            {getIcon(icon)}
                         </button>
                       ))}
                    </div>
                 </div>
                 
                 <div className="flex gap-3 pt-2">
                    <button type="button" onClick={() => setShowModal(false)} className="flex-1 py-2 text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg">Cancel</button>
                    <button type="submit" className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium">Save Goal</button>
                 </div>
              </form>
           </div>
        </div>
      )}
    </div>
  );
};
