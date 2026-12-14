export type UserRole = 'user' | 'admin';
export type UserStatus = 'active' | 'flagged' | 'suspended';
export type WithdrawalMethod = 'upi' | 'bank' | 'google_play' | 'flipkart';
export type WithdrawalStatus = 'pending' | 'approved' | 'rejected';
export type RewardStatus = 'pending' | 'verified' | 'revoked';
export type FraudSeverity = 'low' | 'medium' | 'high';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRole;
  status: UserStatus;
  availableCoins: number;
  pendingCoins: number;
  totalEarnedCoins: number;
  totalEarnedInr: number;
  riskScore: number;
  upiId: string;
  bankHolder: string;
  bankAccount: string;
  bankIfsc: string;
  adsWatchedToday: number;
  dailyAdLimit: number;
  cooldownRemainingSec: number;
  createdAt: string;
}

export interface AdCampaign {
  id: string;
  adUnitId: string;
  network: string;
  title: string;
  advertiser: string;
  category: string;
  durationSec: number;
  estEcpmInr: number;
  estCoinRange: string;
  bannerImage: string;
  active: boolean;
}

export interface AdSessionStartResponse {
  sessionId: string;
  nonce: string;
  minDurationSec: number;
  startedAtMs: number;
  campaign: AdCampaign;
}

export interface AdCompleteResponse {
  status: 'pending' | 'verified';
  coinsAwarded: number;
  grossRevenueInr: number;
  netRevenueInr: number;
  userShareInr: number;
  ownerShareInr: number;
  adUnitId: string;
  message: string;
}

export interface RewardLedgerEntry {
  id: string;
  userId: string;
  adUnitId: string;
  advertiser: string;
  grossRevenueInr: number;
  netRevenueInr: number;
  userShareInr: number;
  ownerShareInr: number;
  coinsCredited: number;
  status: RewardStatus;
  createdAt: string;
}

export interface WithdrawalRecord {
  id: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  userMobile?: string;
  method: WithdrawalMethod;
  coinsAmount: number;
  inrAmount: number;
  destinationMasked: string;
  destinationFull?: string;
  status: WithdrawalStatus;
  utrReference: string;
  adminNote: string;
  createdAt: string;
  processedAt: string | null;
}

export interface FraudAlertRecord {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  eventType: string;
  severity: FraudSeverity;
  details: string;
  ipAddress: string;
  resolved: boolean;
  createdAt: string;
}

export interface PlatformSettings {
  minWithdrawalCoins: number;
  dailyAdLimit: number;
  cooldownSeconds: number;
  coinsPerInr: number;
  admobMode: string;
  admobAppId?: string;
}

export interface AdminUserSummary {
  id: string;
  fullName: string;
  email: string;
  mobile: string;
  role: UserRole;
  status: UserStatus;
  availableCoins: number;
  pendingCoins: number;
  totalEarnedCoins: number;
  totalEarnedInr: number;
  riskScore: number;
  adsWatchedToday: number;
  createdAt: string;
}

export interface AdminOverviewData {
  metrics: {
    totalUsers: number;
    activeUsers: number;
    flaggedUsers: number;
    totalVerifiedAds: number;
    totalGrossRevenueInr: number;
    totalNetRevenueInr: number;
    userPoolInr: number;
    ownerShareInr: number;
    pendingWithdrawalsCount: number;
    pendingWithdrawalsInr: number;
    approvedWithdrawalsInr: number;
    unresolvedFraudCount: number;
  };
  settings: PlatformSettings;
  users: AdminUserSummary[];
  withdrawals: WithdrawalRecord[];
  fraudAlerts: FraudAlertRecord[];
  recentLedger: (RewardLedgerEntry & { userName?: string })[];
  campaigns: AdCampaign[];
}

export interface QuizQuestionResponse {
  questionId: string;
  prompt: string;
  options: number[];
  stats: {
    correctCount: number;
    totalAttempts: number;
  };
}

export interface QuizSubmitResponse {
  correct: boolean;
  expectedAnswer: number;
  canTriggerAd: boolean;
  cooldownRemainingSec: number;
  dailyLimitReached: boolean;
  message: string;
  stats: {
    correctCount: number;
    totalAttempts: number;
  };
}
