import { GoogleGenAI, Type } from "@google/genai";

export async function analyzeMarket() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  
  const prompt = `
    You are a senior financial analyst. Monitor and analyze the following for a Chinese investor:
    1. Donald Trump's latest public statements (from social media, news, or speeches). 
       Identify any comments that could disrupt global or Chinese markets (e.g., tariffs, trade, tech restrictions).
       Provide: What he said (original English and Chinese translation), his possible strategic purpose, and potential impact on Gold (AU9999), Nasdaq, A-shares, and Dividend ETF (515180).
    2. Current performance of:
       - Gold (AU9999, Shanghai Gold Exchange, price in CNY/g)
       - Nasdaq 100 Index
       - Chinese A-share Index (CSI 300)
       - Dividend ETF E Fund (Code: 515180)
    
    Check if any of these have moved significantly today:
    - Drop > 2% or Rise > 1%.
    
    If such moves occur, provide a detailed "Operation Analysis" (分析可以进行的操作) in Chinese, suggesting potential strategies (e.g., hedging, buying the dip, or staying cautious).

    Return the analysis in JSON format. Use Chinese for all descriptive fields.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          trump: {
            type: Type.OBJECT,
            properties: {
              statement: { type: Type.STRING },
              originalStatement: { type: Type.STRING },
              purpose: { type: Type.STRING },
              impact: { type: Type.STRING },
              timestamp: { type: Type.STRING }
            },
            required: ["statement", "originalStatement", "purpose", "impact"]
          },
          market: {
            type: Type.OBJECT,
            properties: {
              gold: { type: Type.STRING },
              nasdaq: { type: Type.STRING },
              ashares: { type: Type.STRING },
              etf515180: { type: Type.STRING },
              analysis: { type: Type.STRING }
            },
            required: ["gold", "nasdaq", "ashares", "etf515180", "analysis"]
          }
        },
        required: ["trump", "market"]
      }
    }
  });

  return JSON.parse(response.text);
}

export async function analyzeHistoricalImpact() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  
  const prompt = `
    You are a senior financial historian. 
    1. Identify 4 significant Trump-related market events and 4 major non-Trump market fluctuations from March 2025 to March 2026.
    2. For each event, provide price/index levels for Gold (AU9999), Nasdaq, A-shares (CSI 300), and Dividend ETF (515180).
    3. Provide a series of 12 points (one per month) covering the year.
    
    Return JSON:
    {
      "events": [
        { "date": "YYYY-MM", "event": "...", "reaction": "...", "significance": "...", "gold": 550, "nasdaq": 17000, "ashares": 3200, "etf515180": 1.2, "isTrumpEvent": true }
      ],
      "series": [
        { 
          "date": "YYYY-MM", 
          "gold": 550, 
          "nasdaq": 17000, 
          "ashares": 3200, 
          "etf515180": 1.2, 
          "event": "Title or null", "isTrumpEvent": bool,
          "marketEvent": { "type": "rise"|"fall", "reason": "..." } | null
        }
      ]
    }
    Use Chinese for descriptions. Sort series by date.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          events: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                date: { type: Type.STRING },
                event: { type: Type.STRING },
                reaction: { type: Type.STRING },
                significance: { type: Type.STRING },
                gold: { type: Type.NUMBER },
                nasdaq: { type: Type.NUMBER },
                ashares: { type: Type.NUMBER },
                etf515180: { type: Type.NUMBER },
                isTrumpEvent: { type: Type.BOOLEAN }
              },
              required: ["date", "event", "reaction", "significance", "gold", "nasdaq", "ashares", "etf515180", "isTrumpEvent"]
            }
          },
          series: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                date: { type: Type.STRING },
                gold: { type: Type.NUMBER },
                nasdaq: { type: Type.NUMBER },
                ashares: { type: Type.NUMBER },
                etf515180: { type: Type.NUMBER },
                event: { type: Type.STRING, nullable: true },
                isTrumpEvent: { type: Type.BOOLEAN, nullable: true },
                marketEvent: {
                  type: Type.OBJECT,
                  nullable: true,
                  properties: {
                    type: { type: Type.STRING },
                    reason: { type: Type.STRING }
                  },
                  required: ["type", "reason"]
                }
              },
              required: ["date", "gold", "nasdaq", "ashares", "etf515180"]
            }
          }
        },
        required: ["events", "series"]
      }
    }
  });

  try {
    return JSON.parse(response.text);
  } catch (e) {
    console.error("Failed to parse JSON response:", response.text);
    throw e;
  }
}

export async function getPreviousDayReview() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  
  const prompt = `
    You are a senior financial analyst. Provide a brief summary of the previous trading day's performance for:
    1. Gold (AU9999, Shanghai Gold Exchange, price in CNY/g)
    2. Nasdaq 100 Index
    3. Chinese A-share Index (CSI 300)
    4. Dividend ETF E Fund (Code: 515180)
    
    Reference data from sources like Alpha Vantage, Sina Finance, Xueqiu, Tushare, and official exchange interfaces.
    The summary should include:
    - Closing prices/index levels.
    - Percentage change.
    - Key drivers for the movement (e.g., economic data, corporate earnings, geopolitical news).
    - A brief outlook for the current day.
    
    Return the review in JSON format with Chinese descriptive fields.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          date: { type: Type.STRING },
          gold: {
            type: Type.OBJECT,
            properties: {
              close: { type: Type.STRING },
              change: { type: Type.STRING },
              summary: { type: Type.STRING }
            },
            required: ["close", "change", "summary"]
          },
          nasdaq: {
            type: Type.OBJECT,
            properties: {
              close: { type: Type.STRING },
              change: { type: Type.STRING },
              summary: { type: Type.STRING }
            },
            required: ["close", "change", "summary"]
          },
          ashares: {
            type: Type.OBJECT,
            properties: {
              close: { type: Type.STRING },
              change: { type: Type.STRING },
              summary: { type: Type.STRING }
            },
            required: ["close", "change", "summary"]
          },
          etf515180: {
            type: Type.OBJECT,
            properties: {
              close: { type: Type.STRING },
              change: { type: Type.STRING },
              summary: { type: Type.STRING }
            },
            required: ["close", "change", "summary"]
          },
          overallSummary: { type: Type.STRING },
          outlook: { type: Type.STRING }
        },
        required: ["date", "gold", "nasdaq", "ashares", "etf515180", "overallSummary", "outlook"]
      }
    }
  });

  return JSON.parse(response.text);
}

export async function getTrumpTweets() {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
  
  const prompt = `
    You are a financial news researcher. Find the 10 most recent posts from Donald Trump on X (formerly Twitter) or Truth Social.
    For each post:
    1. Provide the content of the post in Chinese translation.
    2. Provide the ORIGINAL English content of the post.
    3. Provide the timestamp.
    4. Determine if this post has a potential impact on financial markets (Gold, Nasdaq, A-shares, ETF 515180).
    5. If it has impact, explain why briefly in Chinese.
    
    Return the data in JSON format as an array of objects.
    Use Chinese for all descriptive fields except the original content.
  `;

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            content: { type: Type.STRING },
            originalContent: { type: Type.STRING },
            timestamp: { type: Type.STRING },
            hasMarketImpact: { type: Type.BOOLEAN },
            impactAnalysis: { type: Type.STRING, nullable: true }
          },
          required: ["content", "originalContent", "timestamp", "hasMarketImpact"]
        }
      }
    }
  });

  return JSON.parse(response.text);
}
