
export enum AssetClass {
  PRIVATE_EQUITY = 'Private Equity',
  PRIVATE_CREDIT = 'Private Credit',
  REAL_ESTATE = 'Real Estate',
  INFRASTRUCTURE = 'Infrastructure',
  ESG = 'ESG',
  VENTURE_CAPITAL = 'Venture Capital',
  M_AND_A = 'M&A',
  ALL_PM_NEWS = 'All PM News'
}

export type TimeFilter = '1D' | '1W' | '1M' | 'CUSTOM';

export interface DateRange {
  start: string;
  end: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  firm: string;
  role: string;
}

export interface NewsItem {
  id: string;
  date: string; // Format: YYYY-MM-DD for internal, exported as DD-MMM-YYYY
  title: string;
  summary: string;
  fullText: string;
  priority: 'High' | 'Medium' | 'Low';
  geography: 'US & Canada' | 'UK & Europe' | 'Asia Pacific' | 'Other Geography';
  domain: 'Private Market' | 'ESG';
  category: AssetClass; // Mapped to Asset Class column
  subTopic: string;
  implications: string[];
  stakeholders: string[];
  dataPoints: string[];
  actionStatus: 'Track' | 'No Action' | 'Follow-up Required' | 'Client Outreach';
  contentType: 'News' | 'Report' | 'Announcement' | 'Opinion' | 'Regulation' | 'Deal Update';
  source: string;
  url: string;
  linkedInPostText: string;
}

export interface GroundingSource {
  title?: string;
  uri?: string;
}

export interface LinkedInPostDraft {
  content: string;
  headlines: string[];
  hashtags: string[];
}

export interface TrendItem {
  theme: string;
  analysis: string;
  linkedInPostText: string;
}
