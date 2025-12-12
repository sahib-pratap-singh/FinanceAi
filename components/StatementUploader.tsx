
import React, { useState, useRef } from 'react';
import { Upload, X, Check, FileImage, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { parseStatementImage, ExtractedTransaction } from '../services/statementParser';
import { CATEGORIES, Account } from '../types';

interface StatementUploaderProps {
  accounts: Account[];
  onImport: (transactions: any[]) => void;
  onClose: () => void;
}

export const StatementUploader: React.FC<StatementUploaderProps> = ({ accounts, onImport, onClose }) => {
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [extractedData, setExtractedData] = useState<ExtractedTransaction[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'upload' | 'processing' | 'review'>('upload');
  
  // Default account to assign imported transactions to
  const [selectedAccountId, setSelectedAccountId] = useState<string>(accounts[0]?.id || '');

  const inputRef = useRef<HTMLInputElement>(null);

  // --- Drag & Drop Handlers ---
  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError("Please upload an image file (PNG, JPG).");
      return;
    }
    setFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setError(null);
    processImage(file);
  };

  // --- Processing Logic ---
  const processImage = async (file: File) => {
    setStep('processing');
    setIsProcessing(true);
    
    try {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onloadend = async () => {
        const base64String = (reader.result as string).split(',')[1];
        const data = await parseStatementImage(base64String, file.type);
        setExtractedData(data);
        setStep('review');
        setIsProcessing(false);
      };
    } catch (err) {
      console.error(err);
      setError("Failed to process image. Please try a clearer image.");
      setStep('upload');
      setIsProcessing(false);
    }
  };

  // --- Review Logic ---
  const handleUpdateRow = (index: number, field: keyof ExtractedTransaction, value: any) => {
    const newData = [...extractedData];
    // @ts-ignore
    newData[index][field] = value;
    
    // Auto-update type if amount sign changes
    if (field === 'amount') {
        const val = parseFloat(value);
        newData[index].type = val >= 0 ? 'income' : 'expense';
    }
    setExtractedData(newData);
  };

  const handleRemoveRow = (index: number) => {
    const newData = [...extractedData];
    newData.splice(index, 1);
    setExtractedData(newData);
  };

  const handleFinalImport = () => {
    if (!selectedAccountId) {
      alert("Please select an account to import these transactions into.");
      return;
    }

    const formattedTransactions = extractedData.map(t => ({
      date: t.date,
      description: t.description,
      amount: Math.abs(t.amount), // Storage expects positive number + type enum
      type: t.amount >= 0 ? 'income' : 'expense',
      category: t.category,
      accountId: selectedAccountId
    }));

    onImport(formattedTransactions);
    onClose();
  };

  // --- UI Renders ---

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 flex items-center justify-center z-50 p-4 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden transition-colors border border-gray-200 dark:border-gray-700">
        
        {/* Header */}
        <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-700">
          <div className="flex items-center space-x-2">
            <div className="bg-blue-100 dark:bg-blue-900/50 p-2 rounded-lg">
                <FileImage className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <h3 className="font-bold text-gray-800 dark:text-white">
              Scan Bank Statement
            </h3>
          </div>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 p-1 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 relative">
          
          {/* STEP 1: UPLOAD */}
          {step === 'upload' && (
            <div 
              className={`h-64 flex flex-col items-center justify-center border-2 border-dashed rounded-xl transition-all ${
                dragActive 
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20' 
                  : 'border-gray-300 dark:border-gray-600 hover:border-blue-400 dark:hover:border-blue-500'
              }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
            >
              <Upload className={`w-12 h-12 mb-4 ${dragActive ? 'text-blue-500' : 'text-gray-400'}`} />
              <p className="text-lg font-medium text-gray-700 dark:text-gray-300">
                Drag & Drop Statement Image
              </p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1 mb-4">
                Supported formats: PNG, JPG
              </p>
              <button 
                onClick={() => inputRef.current?.click()}
                className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors shadow-sm"
              >
                Browse Files
              </button>
              <input 
                ref={inputRef}
                type="file" 
                className="hidden" 
                onChange={handleChange}
                accept="image/*"
              />
              {error && (
                <div className="mt-4 flex items-center text-red-500 text-sm bg-red-50 dark:bg-red-900/20 px-3 py-1 rounded-full">
                  <AlertCircle className="w-4 h-4 mr-2" />
                  {error}
                </div>
              )}
            </div>
          )}

          {/* STEP 2: PROCESSING */}
          {step === 'processing' && (
            <div className="h-full flex flex-col items-center justify-center py-12">
               <div className="relative w-48 h-64 bg-gray-100 dark:bg-gray-900 rounded-lg overflow-hidden shadow-lg border border-gray-200 dark:border-gray-700 mb-6">
                 {previewUrl && <img src={previewUrl} alt="Preview" className="w-full h-full object-cover opacity-50" />}
                 <div className="absolute inset-0 flex items-center justify-center">
                    <div className="absolute inset-0 bg-blue-500/10 animate-pulse"></div>
                    <div className="w-full h-1 bg-blue-500 absolute top-0 animate-[scan_2s_ease-in-out_infinite]"></div>
                 </div>
               </div>
               <h4 className="text-xl font-semibold text-gray-900 dark:text-white flex items-center">
                 <Loader2 className="w-6 h-6 mr-3 animate-spin text-blue-500" />
                 Analyzing Statement...
               </h4>
               <p className="text-gray-500 dark:text-gray-400 mt-2 text-center max-w-sm">
                 Gemini AI is reading transaction rows, identifying dates, and categorizing merchants.
               </p>
            </div>
          )}

          {/* STEP 3: REVIEW */}
          {step === 'review' && (
            <div className="space-y-4">
               <div className="flex justify-between items-center bg-blue-50 dark:bg-blue-900/20 p-4 rounded-xl border border-blue-100 dark:border-blue-800">
                  <div className="flex items-center space-x-4">
                     {previewUrl && (
                       <img src={previewUrl} className="w-12 h-12 object-cover rounded-lg border border-gray-200 dark:border-gray-700" alt="Thumb" />
                     )}
                     <div>
                       <h4 className="font-bold text-gray-900 dark:text-white">{extractedData.length} Transactions Found</h4>
                       <p className="text-sm text-gray-500 dark:text-gray-400">Review and edit before importing.</p>
                     </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-700 dark:text-gray-300 mb-1">Assign to Account</label>
                    <select 
                      className="p-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                      value={selectedAccountId}
                      onChange={(e) => setSelectedAccountId(e.target.value)}
                    >
                      {accounts.map(acc => (
                        <option key={acc.id} value={acc.id}>{acc.name}</option>
                      ))}
                    </select>
                  </div>
               </div>

               <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden shadow-sm">
                 <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
                   <table className="w-full text-left text-sm">
                     <thead className="bg-gray-50 dark:bg-gray-700 text-gray-500 dark:text-gray-400 uppercase text-xs sticky top-0 z-10 shadow-sm">
                       <tr>
                         <th className="px-4 py-3 bg-gray-50 dark:bg-gray-700">Date</th>
                         <th className="px-4 py-3 bg-gray-50 dark:bg-gray-700">Description</th>
                         <th className="px-4 py-3 bg-gray-50 dark:bg-gray-700">Category</th>
                         <th className="px-4 py-3 text-right bg-gray-50 dark:bg-gray-700">Amount</th>
                         <th className="px-4 py-3 w-10 bg-gray-50 dark:bg-gray-700"></th>
                       </tr>
                     </thead>
                     <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                       {extractedData.map((row, idx) => (
                         <tr key={idx} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors group">
                           <td className="px-4 py-2">
                             <input 
                               type="date" 
                               value={row.date}
                               onChange={(e) => handleUpdateRow(idx, 'date', e.target.value)}
                               className="bg-transparent border-none text-gray-900 dark:text-gray-200 focus:ring-0 p-0 w-32"
                             />
                           </td>
                           <td className="px-4 py-2">
                             <input 
                               type="text" 
                               value={row.description}
                               onChange={(e) => handleUpdateRow(idx, 'description', e.target.value)}
                               className="bg-transparent border-b border-transparent focus:border-blue-500 text-gray-900 dark:text-white focus:ring-0 p-1 w-full"
                             />
                           </td>
                           <td className="px-4 py-2">
                             <select 
                               value={row.category}
                               onChange={(e) => handleUpdateRow(idx, 'category', e.target.value)}
                               className="bg-transparent text-gray-700 dark:text-gray-300 border-none focus:ring-0 p-0 text-sm cursor-pointer [&>option]:bg-white [&>option]:dark:bg-gray-800"
                             >
                               {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                             </select>
                           </td>
                           <td className="px-4 py-2 text-right">
                             <input 
                               type="number" 
                               value={row.amount}
                               onChange={(e) => handleUpdateRow(idx, 'amount', e.target.value)}
                               className={`bg-transparent border-b border-transparent focus:border-blue-500 focus:ring-0 p-1 w-24 text-right font-medium ${row.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}
                             />
                           </td>
                           <td className="px-4 py-2 text-center">
                             <button onClick={() => handleRemoveRow(idx)} className="text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                               <X className="w-4 h-4" />
                             </button>
                           </td>
                         </tr>
                       ))}
                     </tbody>
                   </table>
                 </div>
               </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-700 flex justify-end space-x-3">
          {step === 'review' ? (
             <>
               <button onClick={() => { setStep('upload'); setExtractedData([]); }} className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg text-sm flex items-center">
                 <RefreshCw className="w-4 h-4 mr-2" /> Start Over
               </button>
               <button onClick={handleFinalImport} className="bg-emerald-600 hover:bg-emerald-700 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors flex items-center shadow-sm">
                 <Check className="w-4 h-4 mr-2" /> Import All Transactions
               </button>
             </>
          ) : (
             <button onClick={onClose} className="px-4 py-2 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg text-sm">
               Cancel
             </button>
          )}
        </div>

      </div>
      <style>{`
        @keyframes scan {
          0% { top: 0%; opacity: 0; }
          20% { opacity: 1; }
          90% { top: 100%; opacity: 1; }
          100% { top: 100%; opacity: 0; }
        }
      `}</style>
    </div>
  );
};
