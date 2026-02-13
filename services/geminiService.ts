
import { GoogleGenAI, Type } from "@google/genai";
import { AssetClass, NewsItem, LinkedInPostDraft, TimeFilter, DateRange, TrendItem } from "../types";

const getAIClient = () => {
  return new GoogleGenAI({ apiKey: process.env.API_KEY });
};

/**
 * Helper to handle API calls with exponential backoff for 429 errors.
 */
async function executeWithRetry<T>(fn: () => Promise<T>, maxRetries = 3, baseDelay = 2000): Promise<T> {
  let lastError: any;
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await fn();
    } catch (error: any) {
      lastError = error;
      const isRateLimit = error?.message?.includes('429') || error?.status === 'RESOURCE_EXHAUSTED' || error?.code === 429;
      if (isRateLimit && i < maxRetries - 1) {
        const delay = baseDelay * Math.pow(2, i);
        console.warn(`Rate limit hit. Retrying in ${delay}ms... (Attempt ${i + 1}/${maxRetries})`);
        await new Promise(resolve => setTimeout(resolve, delay));
        continue;
      }
      throw error;
    }
  }
  throw lastError;
}

/**
 * Calculates a simple similarity score between two strings.
 */
function calculateSimilarity(str1: string, str2: string): number {
  const s1 = str1.toLowerCase();
  const s2 = str2.toLowerCase();
  let matches = 0;
  const words = s1.split(/\s+/);
  for (const word of words) {
    if (word.length > 3 && s2.includes(word)) {
      matches++;
    }
  }
  return matches;
}

export const fetchMarketNews = async (
  category: AssetClass, 
  timeFilter: TimeFilter, 
  customRange?: DateRange
): Promise<{ news: NewsItem[], sources: any[] }> => {
  const ai = getAIClient();
  const today = new Date().toISOString().split('T')[0];
  
  let timeConstraint = "";
  if (timeFilter === '1D') timeConstraint = "published strictly within the last 24 hours (from " + today + ")";
  else if (timeFilter === '1W') timeConstraint = "published strictly within the last 7 days";
  else if (timeFilter === '1M') timeConstraint = "published strictly within the last 30 days";
  else if (timeFilter === 'CUSTOM' && customRange) {
    timeConstraint = `published strictly between ${customRange.start} and ${customRange.end}`;
  }

  const prompt = `You are a Senior Market Intelligence Researcher for a top-tier consulting firm. Today's date is ${today}.
  
  TASK:
  Find 6-8 high-impact, professional news articles or institutional reports for the ${category} asset class ${timeConstraint}.
  
  STRICT SOURCE & LINK RULES:
  1. USE GOOGLE SEARCH to identify specific, real news stories. 
  2. DEEP LINKS ONLY: The 'url' field MUST be a direct deep-link to the article (e.g., https://www.bloomberg.com/news/articles/2025-02-12/headline-slug). 
  3. NO GENERIC URLS: Do not provide homepages like 'bloomberg.com', 'reuters.com', or 'wsj.com'. 
  4. VERIFIED SOURCES: Prioritize Bloomberg, Reuters, Financial Times (FT), WSJ, Pitchbook, PE Hub, and official press releases from firms (Blackstone, KKR, Carlyle, Brookfield, Apollo).
  5. RECENCY CHECK: Validate the publication date. Do not include news older than the specified time horizon.
  
  JSON STRUCTURE:
  Return an array of objects with these fields:
  - date: YYYY-MM-DD
  - title: The EXACT headline from the source
  - summary: 3-4 line strategic summary
  - fullText: 8-12 line deep narrative including market context and consultant-level implications
  - priority: 'High', 'Medium', or 'Low'
  - geography: Specific region
  - domain: 'Private Market' or 'ESG'
  - subTopic: (e.g., 'Cap Raise', 'Secondary Exit')
  - implications: array of 3-5 impact strings
  - stakeholders: array of specific firms/entities
  - dataPoints: array of specific figures/metrics
  - actionStatus: 'Track', 'No Action', 'Follow-up Required', or 'Client Outreach'
  - contentType: 'News', 'Report', 'Deal Update', 'Opinion'
  - source: Name of the publication
  - linkedInPostText: 3-5 lines of professional draft post (no emojis)
  - url: THE DIRECT VERIFIED DEEP-LINK TO THE ARTICLE`;

  return executeWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-3-pro-preview", 
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              date: { type: Type.STRING },
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              fullText: { type: Type.STRING },
              priority: { type: Type.STRING },
              geography: { type: Type.STRING },
              domain: { type: Type.STRING },
              subTopic: { type: Type.STRING },
              implications: { type: Type.ARRAY, items: { type: Type.STRING } },
              stakeholders: { type: Type.ARRAY, items: { type: Type.STRING } },
              dataPoints: { type: Type.ARRAY, items: { type: Type.STRING } },
              actionStatus: { type: Type.STRING },
              contentType: { type: Type.STRING },
              source: { type: Type.STRING },
              linkedInPostText: { type: Type.STRING },
              url: { type: Type.STRING }
            },
            required: ["date", "title", "summary", "fullText", "priority", "geography", "domain", "subTopic", "implications", "stakeholders", "dataPoints", "actionStatus", "contentType", "source", "linkedInPostText", "url"]
          }
        }
      },
    });

    const newsData = JSON.parse(response.text || "[]");
    const groundingChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];

    const validatedNews = newsData.map((item: any) => {
      let finalUrl = item.url;
      const isGeneric = !finalUrl || finalUrl.length < 25 || finalUrl.endsWith('.com') || finalUrl.endsWith('.com/') || (!finalUrl.includes('.html') && !finalUrl.includes('/20') && finalUrl.split('/').length < 4);
      
      if (isGeneric && groundingChunks.length > 0) {
        let bestMatch = null;
        let highestScore = 0;
        for (const chunk of groundingChunks) {
          if (chunk.web?.uri && chunk.web?.title) {
            const score = calculateSimilarity(item.title, chunk.web.title);
            if (score > highestScore) {
              highestScore = score;
              bestMatch = chunk.web.uri;
            }
          }
        }
        if (bestMatch && highestScore > 2) finalUrl = bestMatch;
      }

      if (!finalUrl || finalUrl === "pending" || finalUrl === "#") {
        finalUrl = groundingChunks[0]?.web?.uri || "https://www.bloomberg.com/asia";
      }

      return {
        ...item,
        id: Math.random().toString(36).substr(2, 9),
        category: category,
        url: finalUrl
      };
    });

    return { news: validatedNews, sources: groundingChunks };
  });
};

export const generateLinkedInPost = async (
  title: string, 
  summary: string, 
  initialDraft: string, 
  userPersona: string
): Promise<LinkedInPostDraft> => {
  const ai = getAIClient();
  const prompt = `As an ${userPersona}, refine the following thought-leadership insight for LinkedIn.
  Original Draft: ${initialDraft}
  Context Title: ${title}
  Context Summary: ${summary}
  
  Requirements: 3-5 lines, professional, crisp language, NO emojis. Focus on market/strategic impact.
  
  Provide:
  - content: Refined post body.
  - headlines: 3 alternative headlines.
  - hashtags: 4-5 relevant industry hashtags (e.g., #PrivateEquity, #AssetManagement).`;

  return executeWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            content: { type: Type.STRING },
            headlines: { type: Type.ARRAY, items: { type: Type.STRING } },
            hashtags: { type: Type.ARRAY, items: { type: Type.STRING } }
          },
          required: ["content", "headlines", "hashtags"]
        }
      }
    });

    return JSON.parse(response.text || "{}");
  });
};

export const generateTopTrends = async (newsItems: NewsItem[]): Promise<TrendItem[]> => {
  if (newsItems.length === 0) return [];
  const ai = getAIClient();
  const newsContext = newsItems.map(item => `Title: ${item.title}\nSummary: ${item.summary}`).join('\n\n');
  const prompt = `Analyze the following collection of professional news and identify exactly 5 key strategic trends.
  
  Rules:
  1. For each trend:
     - theme: Professional title (ALL CAPS)
     - analysis: 3-4 concise sentences of synthesis
     - linkedInPostText: 3-5 line professional draft (no emojis).
  
  News Items:
  ${newsContext}`;

  return executeWithRetry(async () => {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              theme: { type: Type.STRING },
              analysis: { type: Type.STRING },
              linkedInPostText: { type: Type.STRING }
            },
            required: ["theme", "analysis", "linkedInPostText"]
          }
        }
      }
    });

    return JSON.parse(response.text || "[]").slice(0, 5);
  });
};
