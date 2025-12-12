
import { Transaction } from "../types";
import { GoogleGenAI, Type } from "@google/genai";

const getApiKey = () => {
  const apiKey = (window as any).process?.env?.API_KEY;
  if (!apiKey) return null;
  return apiKey;
};

export interface PurchaseAnalysis {
  item: string;
  estimatedPrice: number;
  verdict: 'STOP' | 'CAUTION' | 'GO';
  advice: string;
  impactOnGoal: string; // e.g. "Delays 'Bali Trip' by 12 days"
}

export const enrichTransactionWithAI = async (transaction: Transaction): Promise<Partial<Transaction>> => {
  return {};
};

export const detectRecurringBills = async (transactions: Transaction[]): Promise<string[]> => {
  const apiKey = getApiKey();
  if (!apiKey || transactions.length < 5) return [];

  try {
    const ai = new GoogleGenAI({ apiKey });
    
    // Prepare data for AI: Limit to last 50 expenses to save context/tokens, 
    // minimal fields needed for pattern recognition
    const simplifiedData = transactions
      .filter(t => t.type === 'expense' && !t.isRecurring) // Only look at non-marked expenses
      .slice(0, 50)
      .map(t => ({
        id: t.id,
        date: t.date,
        desc: t.description,
        amt: t.amount
      }));

    if (simplifiedData.length === 0) return [];

    const prompt = `
      Analyze this list of transactions. 
      Identify transaction IDs that appear to be recurring subscriptions or bills (like Netflix, Rent, Spotify, Utilities, Internet) based on:
      1. Similar descriptions (fuzzy match) occurring multiple times.
      2. Same or very similar amounts.
      3. Regular time intervals (monthly, weekly).
      
      Return a JSON object containing an array 'recurringIds' with the IDs of the transactions that should be marked as recurring.
    `;

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: {
        parts: [
          { text: JSON.stringify(simplifiedData) },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recurringIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING }
            }
          }
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    return result.recurringIds || [];

  } catch (error) {
    console.error("Error detecting recurring bills:", error);
    return [];
  }
};

export const analyzePurchaseIntent = async (
  base64Image: string, 
  mimeType: string,
  financialContext: { 
    freeCash: number; 
    topGoalName: string; 
    dailySavings: number 
  }
): Promise<PurchaseAnalysis> => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API Key missing");

  try {
    const ai = new GoogleGenAI({ apiKey });
    const modelId = "gemini-2.5-flash"; // Multimodal

    const prompt = `
      You are a strict financial advisor. Analyze the product in this image.
      
      Financial Context:
      - The user has $${financialContext.freeCash} monthly free cash (disposable income).
      - They are saving for '${financialContext.topGoalName}'.
      - They save roughly $${financialContext.dailySavings.toFixed(2)} per day.

      Tasks:
      1. Identify the item and estimate its US market price (be conservative, assume full retail).
      2. Determine a VERDICT:
         - 'STOP' if Estimated Price > Monthly Free Cash.
         - 'CAUTION' if Estimated Price < Monthly Free Cash BUT Price > (Monthly Free Cash * 0.20).
         - 'GO' if Price is trivial (e.g. < 5% of free cash).
      3. Calculate 'impactOnGoal': (Estimated Price / Daily Savings) = Days Delayed. Format as "Delays '${financialContext.topGoalName}' by X days".
      4. Provide short, punchy 'advice'.
      
      Return JSON only.
    `;

    const response = await ai.models.generateContent({
      model: modelId,
      contents: {
        parts: [
          { inlineData: { mimeType: mimeType, data: base64Image } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            item: { type: Type.STRING },
            estimatedPrice: { type: Type.NUMBER },
            verdict: { type: Type.STRING, enum: ['STOP', 'CAUTION', 'GO'] },
            advice: { type: Type.STRING },
            impactOnGoal: { type: Type.STRING }
          }
        }
      }
    });

    const text = response.text;
    if (!text) throw new Error("No response");
    return JSON.parse(text);

  } catch (error) {
    console.error("Purchase analysis failed:", error);
    return {
      item: "Unknown Item",
      estimatedPrice: 0,
      verdict: "CAUTION",
      advice: "Could not analyze image. Proceed with caution.",
      impactOnGoal: "Unknown impact"
    };
  }
};
