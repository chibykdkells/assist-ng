import { StatusBar } from "expo-status-bar";
import * as ImagePicker from "expo-image-picker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  SafeAreaView,
  StatusBar as RNStatusBar,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import type {
  AdminFeeMode,
  ApiEnvelope,
  AssistScoreResponse,
  ContributionPaymentResponse,
  CooperativeDetailResponse,
  CooperativeInvitationCreateResponse,
  CooperativeInvitationRespondResponse,
  CooperativeMemberPromoteResponse,
  CooperativeMyInvitationsListResponse,
  CooperativeProposalCreateResponse,
  CooperativeProposalsListResponse,
  CooperativeProposalVoteResponse,
  P2PAgreementActionResponse,
  P2PAgreementCreateResponse,
  P2PAgreementsMineListResponse,
  TradeCreditAgreementsMineListResponse,
  TradeCreditAgreementCreateResponse,
  PublicTradeCreditAgreement,
  CooperativeResponse,
  CooperativesListResponse,
  CyclesListResponse,
  GovernanceProposalResponse,
  GovernanceProposalsListResponse,
  GroupDetailResponse,
  GroupJoinConsentResponse,
  GroupJoinRequestResponse,
  GroupJoinResponse,
  GroupsListResponse,
  LoginResponse,
  NotificationPreferenceResponse,
  NotificationReadResponse,
  NotificationsListResponse,
  PublicContributionCycle,
  PublicGroup,
  PublicNotification,
  RegisterResponse,
  ReportCategory,
  ReportCreateResponse,
  ReportsMineListResponse,
  AuthVerificationResponse,
  IdentityVerificationResponse,
  WalletDepositResponse,
  WalletResponse,
  WalletTransactionsListResponse,
  WalletWithdrawResponse,
  UserRole
} from "@assist/shared";
import {
  MobileOverflowMenu,
  MobileTabBar,
  catBadgeStyle,
  type CatTone,
  type MobileTab,
  type MobileTabDef
} from "./src/navigation";
import { WalletScreen as ExtractedWalletScreen } from "./src/screens/wallet-screen";
import { extractInvoiceFromImage, type ExtractedInvoiceData } from "./src/ocr/invoice-parser";

type LoadingState =
  | "idle"
  | "login"
  | "register"
  | "verify"
  | "wallet"
  | "identity"
  | "group"
  | "createGroup"
  | "admin"
  | "refresh"
  | "pay"
  | "notification"
  | "preference"
  | "vote"
  | "deposit"
  | "withdraw"
  | "cooperative"
    | "report"
    | "p2p"
    | "tradecredit";
type AuthMode = "login" | "register" | "verify" | "forgot";

type AccountRole = Extract<UserRole, "INDIVIDUAL_USER" | "GROUP_ADMIN" | "COOPERATIVE_ADMIN">;

const HEADLINE_ENDINGS = ["You Lend.", "You Trade.", "You Contribute.", "Home Delivery."];

type VerificationStatusResponse = {
  verification: {
    financialProfileVerified: boolean;
    identityVerified: boolean;
    selfieReference: string | null;
    trustVerified: boolean;
  } | null;
};

// API URL: Use machine's network IP for Expo Go (localhost won't work from phone)
// Physical devices on same network can reach the API at this address
const defaultApiBaseUrl = "http://192.168.100.4:3007/api";
let currentApiBaseUrl = defaultApiBaseUrl; // Will be updated by App component if needed

// "Secure Infrastructure" design system tokens — same values adopted into
// apps/web/app/styles.css (Slice 40), pulled from the Stitch project
// "Assist Financial Trust Infrastructure". Used for new/rebuilt mobile
// components only; the rest of this file's literal colors are a planned
// follow-up, not migrated here.
const theme = {
  primary: "#003087",
  onPrimary: "#ffffff",
  primaryContainer: "#d7e9ff",
  onPrimaryContainer: "#001c64",
  secondary: "#0070e0",
  onSecondary: "#ffffff",
  secondaryContainer: "#cce7ff",
  onSecondaryContainer: "#003f8f",
  tertiary: "#9a6400",
  tertiaryContainer: "#ffd87a",
  onTertiaryContainer: "#4d3100",
  surfaceContainerLowest: "#ffffff",
  surfaceContainerLow: "#f0f5fb",
  surfaceContainer: "#e7f0fa",
  surfaceContainerHigh: "#dce8f5",
  onSurface: "#0b1f33",
  onSurfaceVariant: "#526578",
  outline: "#6f7f90",
  outlineVariant: "#c8d6e5",

  // Semantic status tones — mirrored from apps/web/app/styles.css.
  success: "#1f8a3f",
  onSuccess: "#ffffff",
  successContainer: "#d4f3dd",
  onSuccessContainer: "#0a4a1f",
  warning: "#d08a10",
  onWarning: "#ffffff",
  warningContainer: "#ffeab3",
  onWarningContainer: "#4a3300",
  info: "#4c3fce",
  onInfo: "#ffffff",
  infoContainer: "#e0dcff",
  onInfoContainer: "#201580",
  danger: "#c8322c",
  dangerContainer: "#ffe1de",
  onDangerContainer: "#7a1210",
  neutral: "#6b7684",
  neutralContainer: "#e5e9ee",
  onNeutralContainer: "#2b323a",

  // Brand accent orange (Claude-Code-style coral) — mirrors --brand-orange
  // in apps/web/app/styles.css.
  brandOrange: "#d97757",

  // Category chip palette — colored badges for transaction/nav items.
  catTransportBg: "#ffe1de",
  catTransportFg: "#c8322c",
  catSoftwareBg: "#d7e9ff",
  catSoftwareFg: "#003087",
  catFoodBg: "#ffeab3",
  catFoodFg: "#7a4b00",
  catOfficeBg: "#e0dcff",
  catOfficeFg: "#4c3fce",
  catHealthBg: "#d4f3dd",
  catHealthFg: "#1f8a3f",
  catUtilitiesBg: "#ffd4b3",
  catUtilitiesFg: "#a15100"
};

function greetingForNow(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function notificationTone(type: string): CatTone {
  const t = type.toUpperCase();
  if (t.includes("DEFAULT") || t.includes("OVERDUE") || t.includes("RECOVERY") || t.includes("FRAUD")) return "transport";
  if (t.includes("REMIND") || t.includes("PENDING") || t.includes("DUE") || t.includes("REVIEW")) return "food";
  if (t.includes("PAID") || t.includes("VERIFIED") || t.includes("COMPLETED") || t.includes("APPROVED")) return "health";
  return "software";
}

function notificationIcon(tone: CatTone): string {
  if (tone === "transport") return "!";
  if (tone === "food") return "⚠";
  if (tone === "health") return "✓";
  return "i";
}

// Mirrors the `reportCategories` value export in @assist/shared — defined
// locally because Metro cannot resolve runtime (non type-only) imports
// from that workspace package, unlike tsc which resolves it fine.
const reportCategories: ReportCategory[] = ["FRAUD", "PAYMENT_DISPUTE", "HARASSMENT", "MISCONDUCT", "OTHER"];
// Four primary tabs at the footer (icon + text). The fifth/sixth screens
// (Ledger, Settings, Support, Account) live in the overflow drawer behind
// the hamburger at the top-left.
function mobileTabsForRole(role: UserRole): MobileTabDef[] {
  if (role === "GROUP_ADMIN") {
    // Business: swap Groups (unused for business) for Trade Credit as a primary tab.
    return [
      { id: "home", label: "Home", icon: "⌂", tone: "software" },
      { id: "wallet", label: "Wallet", icon: "₦", tone: "health" },
      { id: "trust", label: "Trust", icon: "✓", tone: "office" },
      { id: "tradecredit", label: "Trade", icon: "▤", tone: "utilities" },
    ];
  }
  const groupsLabel = role === "COOPERATIVE_ADMIN" ? "Circles" : "Groups";
  return [
    { id: "home", label: "Home", icon: "⌂", tone: "software" },
    { id: "wallet", label: "Wallet", icon: "₦", tone: "health" },
    { id: "trust", label: "Trust", icon: "✓", tone: "office" },
    { id: "groups", label: groupsLabel, icon: "◉", tone: "food" },
  ];
}

function mobileOverflowFor(role: UserRole): MobileTabDef[] {
  const lendingLabel = role === "GROUP_ADMIN" ? "Trade Agreements" : "Personal Lending";
  const base: MobileTabDef[] = [
    { id: "profile", label: "Account", icon: "◐", tone: "neutral" },
    { id: "lending", label: lendingLabel, icon: "↔", tone: "office" },
    { id: "reports", label: "My Reports", icon: "!", tone: "transport" },
    { id: "settings", label: "Settings", icon: "⚙", tone: "software" },
    { id: "support", label: "Support", icon: "?", tone: "health" },
  ];
  // Businesses can snap and send invoices to customers over WhatsApp.
  if (role === "GROUP_ADMIN") {
    base.splice(1, 0, { id: "invoice", label: "Track balance", icon: "💰", tone: "software" });
  }
  // Individuals can be on the buyer side of trade credit, so they get a
  // drawer entry. Business has it as a primary tab; cooperatives run
  // community lending through circles instead, so they don't see it.
  if (role === "INDIVIDUAL_USER") {
    base.splice(2, 0, { id: "tradecredit", label: "Trade Credit", icon: "▤", tone: "utilities" });
  }
  return base;
}

const accountRoleOptions: Array<{
  role: AccountRole;
  title: string;
  description: string;
  symbol: string;
}> = [
  {
    role: "INDIVIDUAL_USER",
    title: "Individual",
    description: "Manage your personal trust score and participate in verification groups with peers.",
    symbol: "I"
  },
  {
    role: "GROUP_ADMIN",
    title: "Business",
    description: "Handle invoicing, trade agreements, and credit sales with institutional reliability.",
    symbol: "B"
  },
  {
    role: "COOPERATIVE_ADMIN",
    title: "Cooperative",
    description: "Manage contribution circles and community-based lending with full transparency.",
    symbol: "C"
  }
];

function groupTrustPoolLabel(tier: string) {
  switch (tier) {
    case "PREMIUM_TRUST":
      return "High-Trust Pool";
    case "ENHANCED":
      return "Balanced Growth";
    default:
      return "Community Pool";
  }
}

function groupTrustRequirementLabel(tier: string) {
  switch (tier) {
    case "PREMIUM_TRUST":
      return "Tier 3 - Trust Verified Required";
    case "ENHANCED":
      return "Tier 2 - Financial Profile Required";
    default:
      return "Tier 1 - Basic Profile";
  }
}

function frequencySuffix(frequency: string) {
  switch (frequency) {
    case "DAILY":
      return "day";
    case "WEEKLY":
      return "wk";
    default:
      return "mo";
  }
}

function accountRoleLabel(role: UserRole) {
  switch (role) {
    case "GROUP_ADMIN":
      return "Business Account";
    case "COOPERATIVE_ADMIN":
      return "Cooperative Account";
    case "PLATFORM_ADMIN":
      return "Platform Account";
    default:
      return "Individual Account";
  }
}

export default function App() {
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [registerStep, setRegisterStep] = useState<"type" | "form">("type");
  const [forgotStep, setForgotStep] = useState<"request" | "reset">("request");
  const [resetToken, setResetToken] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [groupCreateOpen, setGroupCreateOpen] = useState(false);
  const [tradeCreditPrefill, setTradeCreditPrefill] = useState<TradeCreditPrefill | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>("home");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [email, setEmail] = useState("admin@assist.local");
  const [phone, setPhone] = useState("+2348012345678");
  const [firstName, setFirstName] = useState("Assist NG");
  const [lastName, setLastName] = useState("Member");
  const [password, setPassword] = useState("Password123!");
  const [selectedAccountRole, setSelectedAccountRole] = useState<AccountRole>("INDIVIDUAL_USER");
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const [apiBaseUrl, setApiBaseUrl] = useState(defaultApiBaseUrl);
  const [verificationToken, setVerificationToken] = useState("1234");

  // Keep module-level currentApiBaseUrl in sync with state for API requests
  useEffect(() => {
    currentApiBaseUrl = apiBaseUrl;
  }, [apiBaseUrl]);
  const [registeredUser, setRegisteredUser] = useState<RegisterResponse["user"] | null>(null);
  const [nextVerificationStep, setNextVerificationStep] =
    useState<RegisterResponse["nextStep"] | AuthVerificationResponse["nextStep"] | null>(null);
  const [session, setSession] = useState<LoginResponse | null>(null);
  const [groups, setGroups] = useState<PublicGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<PublicGroup | null>(null);
  const [selectedGroupDetail, setSelectedGroupDetail] = useState<GroupDetailResponse | null>(null);
  const [joinMessage, setJoinMessage] = useState("I would like to join this Assist NG group.");
  const [newGroupName, setNewGroupName] = useState("Assist NG Round");
  const [newContributionAmount, setNewContributionAmount] = useState("5000");
  const [newMemberCap, setNewMemberCap] = useState("12");
  const [newAdminFeeEnabled, setNewAdminFeeEnabled] = useState(false);
  const [newAdminFeeAmount, setNewAdminFeeAmount] = useState("0");
  const [joinAdminFeeMode, setJoinAdminFeeMode] = useState<AdminFeeMode>("TOP_UP");
  const [cycles, setCycles] = useState<PublicContributionCycle[]>([]);
  const [cooperatives, setCooperatives] = useState<CooperativesListResponse>({ cooperatives: [] });
  const [selectedCooperative, setSelectedCooperative] = useState<CooperativeDetailResponse | null>(null);
  const [myCooperativeInvitations, setMyCooperativeInvitations] = useState<CooperativeMyInvitationsListResponse>({
    invitations: []
  });
  const [newCooperativeName, setNewCooperativeName] = useState("Assist NG Cooperative");
  const [newCooperativeLegalName, setNewCooperativeLegalName] = useState("Assist NG Cooperative Society Limited");
  const [newCooperativeRegistrationNumber, setNewCooperativeRegistrationNumber] = useState("");
  const [newCooperativeTin, setNewCooperativeTin] = useState("");
  const [newCooperativeCertificateReference, setNewCooperativeCertificateReference] = useState("mock-cert-mobile");
  const [inviteCooperativeEmail, setInviteCooperativeEmail] = useState("");
  const [cooperativeProposals, setCooperativeProposals] = useState<CooperativeProposalsListResponse>({ proposals: [] });
  const [governanceReason, setGovernanceReason] = useState("");
  const [myP2PAgreements, setMyP2PAgreements] = useState<P2PAgreementsMineListResponse>({ agreements: [] });
  const [myTradeCreditAgreements, setMyTradeCreditAgreements] = useState<TradeCreditAgreementsMineListResponse>({ agreements: [] });
  const [p2pBorrowerEmail, setP2pBorrowerEmail] = useState("");
  const [p2pPrincipalAmount, setP2pPrincipalAmount] = useState("10000");
  const [p2pInterestAmount, setP2pInterestAmount] = useState("1000");
  const [p2pPurpose, setP2pPurpose] = useState("");
  const [p2pBorrowerPhone, setP2pBorrowerPhone] = useState("");
  const [p2pBorrowerWhatsappOptIn, setP2pBorrowerWhatsappOptIn] = useState(false);
  const [p2pDueAt, setP2pDueAt] = useState("");
  const [p2pRepaymentAmount, setP2pRepaymentAmount] = useState("");
  const [myReports, setMyReports] = useState<ReportsMineListResponse>({ reports: [] });
  const [reportCategory, setReportCategory] = useState<ReportCategory>("OTHER");
  const [reportDescription, setReportDescription] = useState("");
  const [governanceProposals, setGovernanceProposals] = useState<GovernanceProposalsListResponse>({ proposals: [] });
  const [lastPayment, setLastPayment] = useState<ContributionPaymentResponse | null>(null);
  const [assistScore, setAssistScore] = useState<AssistScoreResponse | null>(null);
  const [wallet, setWallet] = useState<WalletResponse | null>(null);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransactionsListResponse>({ transactions: [] });
  const [depositAmount, setDepositAmount] = useState("5000");
  const [withdrawAmount, setWithdrawAmount] = useState("1000");
  const [identity, setIdentity] = useState<IdentityVerificationResponse | null>(null);
  const [verificationStatus, setVerificationStatus] = useState<VerificationStatusResponse | null>(null);
  const [dateOfBirth, setDateOfBirth] = useState("1990-01-01");
  const [stateName, setStateName] = useState("Lagos");
  const [lga, setLga] = useState("Ikeja");
  const [city, setCity] = useState("Ikeja");
  const [address, setAddress] = useState("1 Assist NG Way, Ikeja");
  const [nin, setNin] = useState("12345678901");
  const [bvn, setBvn] = useState("10987654321");
  const [selfieReference, setSelfieReference] = useState("mock-selfie-mobile");
  const [notifications, setNotifications] = useState<NotificationsListResponse>({
    notifications: [],
    unreadCount: 0
  });
  const [notificationPreference, setNotificationPreference] =
    useState<NotificationPreferenceResponse["preference"] | null>(null);
  const [selectedNotification, setSelectedNotification] = useState<PublicNotification | null>(null);
  const [loading, setLoading] = useState<LoadingState>("idle");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const intervalId = setInterval(() => {
      setHeadlineIndex((index) => (index + 1) % HEADLINE_ENDINGS.length);
    }, 2600);
    return () => clearInterval(intervalId);
  }, []);

  async function onLogin() {
    setLoading("login");
    setMessage(null);

    try {
      const nextSession = await login(email, password);
      setSession(nextSession);
      setMobileTab("home");
      await loadDashboard(nextSession.tokens.accessToken);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to sign in.");
    } finally {
      setLoading("idle");
    }
  }

  async function onRequestPasswordReset() {
    if (!email.trim()) {
      setMessage("Enter your account email first.");
      return;
    }
    setLoading("login");
    setMessage(null);
    try {
      const result = await requestPasswordReset(email.trim());
      setForgotStep("reset");
      setMessage(result.message);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to request a reset.");
    } finally {
      setLoading("idle");
    }
  }

  async function onSubmitPasswordReset() {
    if (resetToken.trim().length < 4 || resetNewPassword.length < 8) {
      setMessage("Enter the reset code and a new password of at least 8 characters.");
      return;
    }
    setLoading("login");
    setMessage(null);
    try {
      const result = await submitPasswordReset(email.trim(), resetToken.trim(), resetNewPassword);
      setPassword(resetNewPassword);
      setResetToken("");
      setResetNewPassword("");
      setForgotStep("request");
      setAuthMode("login");
      setMessage(result.message);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to reset password.");
    } finally {
      setLoading("idle");
    }
  }

  async function onRegister() {
    setLoading("register");
    setMessage(null);

    try {
      const response = await register({
        email,
        firstName,
        lastName,
        password,
        phone,
        role: selectedAccountRole
      });
      setRegisteredUser(response.user);
      setNextVerificationStep(response.nextStep);
      setAuthMode("verify");
      setMessage("Account created. Verify email and phone to continue.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to register.");
    } finally {
      setLoading("idle");
    }
  }

  async function onVerifyEmail() {
    setLoading("verify");
    setMessage(null);

    try {
      const response = await verifyEmail(email, verificationToken);
      setRegisteredUser(response.user);
      setNextVerificationStep(response.nextStep);
      setMessage(response.nextStep === "CREATE_WALLET" ? "Email verified. You can sign in." : "Email verified.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to verify email.");
    } finally {
      setLoading("idle");
    }
  }

  async function onVerifyPhone() {
    setLoading("verify");
    setMessage(null);

    try {
      const response = await verifyPhone(phone, verificationToken);
      setRegisteredUser(response.user);
      setNextVerificationStep(response.nextStep);
      setMessage(response.nextStep === "CREATE_WALLET" ? "Phone verified. You can sign in." : "Phone verified.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to verify phone.");
    } finally {
      setLoading("idle");
    }
  }

  async function onCreateWallet() {
    if (!session) {
      return;
    }

    setLoading("wallet");
    setMessage(null);

    try {
      const nextWallet = await createWallet(session.tokens.accessToken, {
        address,
        city,
        dateOfBirth,
        firstName: session.user.firstName || firstName,
        lastName: session.user.lastName || lastName,
        lga,
        state: stateName
      });
      setWallet(nextWallet);
      setVerificationStatus(await getVerificationStatus(session.tokens.accessToken));
      setMessage("Wallet created. Identity verification is next.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to create wallet.");
    } finally {
      setLoading("idle");
    }
  }

  async function onDeposit() {
    if (!session) {
      return;
    }

    const amount = Number(depositAmount);
    if (!Number.isFinite(amount) || amount < 100) {
      setMessage("Enter a deposit amount of at least NGN 100.");
      return;
    }

    setLoading("deposit");
    setMessage(null);

    try {
      const result = await depositToWallet(session.tokens.accessToken, amount);
      setWallet({ wallet: result.wallet, nextStep: "IDENTITY_VERIFICATION" });
      setWalletTransactions(await getWalletTransactions(session.tokens.accessToken));
      setMessage(`Deposited NGN ${amount.toLocaleString()}. New balance: NGN ${result.wallet.balance.toLocaleString()}.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to deposit funds.");
    } finally {
      setLoading("idle");
    }
  }

  async function onWithdraw() {
    if (!session) {
      return;
    }

    const amount = Number(withdrawAmount);
    if (!Number.isFinite(amount) || amount < 100) {
      setMessage("Enter a withdrawal amount of at least NGN 100.");
      return;
    }

    setLoading("withdraw");
    setMessage(null);

    try {
      const result = await withdrawFromWallet(session.tokens.accessToken, amount);
      setWallet({ wallet: result.wallet, nextStep: "IDENTITY_VERIFICATION" });
      setWalletTransactions(await getWalletTransactions(session.tokens.accessToken));
      setMessage(`Withdrew NGN ${amount.toLocaleString()}. New balance: NGN ${result.wallet.balance.toLocaleString()}.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to withdraw funds.");
    } finally {
      setLoading("idle");
    }
  }

  async function onVerifyIdentity() {
    if (!session) {
      return;
    }

    setLoading("identity");
    setMessage(null);

    try {
      const nextIdentity = await verifyIdentity(session.tokens.accessToken, {
        bvn,
        nin,
        selfieReference
      });
      setIdentity(nextIdentity);
      setVerificationStatus(await getVerificationStatus(session.tokens.accessToken));
      setAssistScore(await getMyAssistScore(session.tokens.accessToken));
      setMessage("Identity verified. You can now join eligible groups.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to verify identity.");
    } finally {
      setLoading("idle");
    }
  }

  async function onRefresh() {
    if (!session) {
      return;
    }

    setLoading("refresh");
    setMessage(null);

    try {
      await loadDashboard(session.tokens.accessToken, selectedGroup?.id);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to refresh member dashboard.");
    } finally {
      setLoading("idle");
    }
  }

  async function onSelectGroup(group: PublicGroup) {
    if (!session) {
      return;
    }

    setSelectedGroup(group);
    setLoading("refresh");
    setMessage(null);

    try {
      const [nextDetail, nextCycles, nextGovernance] = await Promise.all([
        getGroupDetail(session.tokens.accessToken, group.id),
        listGroupCycles(session.tokens.accessToken, group.id),
        listGovernanceProposals(session.tokens.accessToken, group.id)
      ]);
      setSelectedGroupDetail(nextDetail);
      setCycles(nextCycles.cycles);
      setGovernanceProposals(nextGovernance);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to load cycles.");
    } finally {
      setLoading("idle");
    }
  }

  async function onSelectCooperative(cooperativeId: string) {
    if (!session) {
      return;
    }

    setLoading("refresh");
    setMessage(null);

    try {
      const [nextDetail, nextProposals] = await Promise.all([
        getCooperativeDetail(session.tokens.accessToken, cooperativeId),
        listCooperativeProposals(session.tokens.accessToken, cooperativeId)
      ]);
      setSelectedCooperative(nextDetail);
      setCooperativeProposals(nextProposals);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to load cooperative.");
    } finally {
      setLoading("idle");
    }
  }

  async function onCreateCooperative() {
    if (
      !session ||
      !newCooperativeName.trim() ||
      !newCooperativeLegalName.trim() ||
      !newCooperativeRegistrationNumber.trim() ||
      !newCooperativeTin.trim() ||
      !newCooperativeCertificateReference.trim()
    ) {
      setMessage("Fill in all cooperative legal fields before creating.");
      return;
    }

    setLoading("cooperative");
    setMessage(null);

    try {
      const created = await createCooperative(session.tokens.accessToken, {
        name: newCooperativeName.trim(),
        legalName: newCooperativeLegalName.trim(),
        registrationNumber: newCooperativeRegistrationNumber.trim(),
        tin: newCooperativeTin.trim(),
        registrationCertificateReference: newCooperativeCertificateReference.trim()
      });
      setNewCooperativeRegistrationNumber("");
      setNewCooperativeTin("");
      setCooperatives(await listCooperatives(session.tokens.accessToken));
      setSelectedCooperative(await getCooperativeDetail(session.tokens.accessToken, created.cooperative.id));
      setMessage(`Cooperative "${created.cooperative.name}" created and is pending verification.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to create cooperative.");
    } finally {
      setLoading("idle");
    }
  }

  async function onInviteCooperativeMember() {
    if (!session || !selectedCooperative || !inviteCooperativeEmail.trim()) {
      return;
    }

    setLoading("cooperative");
    setMessage(null);

    try {
      await inviteCooperativeMember(session.tokens.accessToken, selectedCooperative.cooperative.id, inviteCooperativeEmail.trim());
      setInviteCooperativeEmail("");
      setSelectedCooperative(await getCooperativeDetail(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setMessage("Invitation sent.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to send invitation.");
    } finally {
      setLoading("idle");
    }
  }

  async function onPromoteCooperativeMember(memberId: string) {
    if (!session || !selectedCooperative) {
      return;
    }

    setLoading("cooperative");
    setMessage(null);

    try {
      await promoteCooperativeMember(session.tokens.accessToken, selectedCooperative.cooperative.id, memberId);
      setSelectedCooperative(await getCooperativeDetail(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setMessage("Member promoted to admin.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to promote member.");
    } finally {
      setLoading("idle");
    }
  }

  async function onProposeCooperativeDemotion(memberId: string) {
    if (!session || !selectedCooperative || governanceReason.trim().length < 10) {
      setMessage("Enter a reason of at least 10 characters before proposing.");
      return;
    }

    setLoading("cooperative");
    setMessage(null);

    try {
      await proposeCooperativeDemotion(session.tokens.accessToken, selectedCooperative.cooperative.id, memberId, governanceReason.trim());
      setGovernanceReason("");
      setCooperativeProposals(await listCooperativeProposals(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setMessage("Demotion proposal created. Other admins must vote.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to propose demotion.");
    } finally {
      setLoading("idle");
    }
  }

  async function onProposeCooperativeRemoval(memberId: string) {
    if (!session || !selectedCooperative || governanceReason.trim().length < 10) {
      setMessage("Enter a reason of at least 10 characters before proposing.");
      return;
    }

    setLoading("cooperative");
    setMessage(null);

    try {
      await proposeCooperativeRemoval(session.tokens.accessToken, selectedCooperative.cooperative.id, memberId, governanceReason.trim());
      setGovernanceReason("");
      setCooperativeProposals(await listCooperativeProposals(session.tokens.accessToken, selectedCooperative.cooperative.id));
      setMessage("Removal proposal created. Other admins must vote.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to propose removal.");
    } finally {
      setLoading("idle");
    }
  }

  async function onCastCooperativeProposalVote(proposalId: string, vote: "APPROVE" | "REJECT") {
    if (!session || !selectedCooperative) {
      return;
    }

    setLoading("cooperative");
    setMessage(null);

    try {
      await castCooperativeProposalVote(session.tokens.accessToken, proposalId, vote);
      const [nextProposals, nextDetail] = await Promise.all([
        listCooperativeProposals(session.tokens.accessToken, selectedCooperative.cooperative.id),
        getCooperativeDetail(session.tokens.accessToken, selectedCooperative.cooperative.id)
      ]);
      setCooperativeProposals(nextProposals);
      setSelectedCooperative(nextDetail);
      setMessage("Vote recorded.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to cast vote.");
    } finally {
      setLoading("idle");
    }
  }

  async function onRespondToCooperativeInvitation(invitationId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) {
      return;
    }

    setLoading("cooperative");
    setMessage(null);

    try {
      await respondToCooperativeInvitation(session.tokens.accessToken, invitationId, status);
      const [nextInvitations, nextCooperatives] = await Promise.all([
        listMyCooperativeInvitations(session.tokens.accessToken),
        listCooperatives(session.tokens.accessToken)
      ]);
      setMyCooperativeInvitations(nextInvitations);
      setCooperatives(nextCooperatives);
      setMessage(status === "ACCEPTED" ? "Invitation accepted." : "Invitation declined.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to respond to invitation.");
    } finally {
      setLoading("idle");
    }
  }

  async function onFileReport() {
    if (!session || reportDescription.trim().length < 10) {
      setMessage("Describe the issue in at least 10 characters before filing.");
      return;
    }

    setLoading("report");
    setMessage(null);

    try {
      await createReport(session.tokens.accessToken, {
        category: reportCategory,
        description: reportDescription.trim()
      });
      setReportDescription("");
      setMyReports(await listMyReports(session.tokens.accessToken));
      setMessage("Report filed. You'll be notified once it's reviewed.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to file report.");
    } finally {
      setLoading("idle");
    }
  }

  async function onProposeP2PAgreement() {
    if (!session || !p2pBorrowerEmail.trim() || !p2pPrincipalAmount || !p2pDueAt) {
      setMessage("Fill in borrower email, principal, and due date before proposing.");
      return;
    }

    setLoading("p2p");
    setMessage(null);

    try {
      const created = await proposeP2PAgreement(session.tokens.accessToken, {
        borrowerEmail: p2pBorrowerEmail.trim(),
        principalAmount: Number(p2pPrincipalAmount),
        interestAmount: p2pInterestAmount ? Number(p2pInterestAmount) : undefined,
        purpose: p2pPurpose.trim() || undefined,
        dueAt: new Date(p2pDueAt).toISOString(),
        borrowerPhone: p2pBorrowerPhone.trim() || undefined,
        borrowerWhatsappOptIn: p2pBorrowerWhatsappOptIn
      });
      setP2pBorrowerEmail("");
      setP2pPurpose("");
      setP2pBorrowerPhone("");
      setP2pBorrowerWhatsappOptIn(false);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setMessage(
        created.agreement.whatsappInviteSentAt
          ? "Loan agreement proposed and a WhatsApp invite was sent to the borrower."
          : "Loan agreement proposed. Awaiting the borrower's response."
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to propose loan agreement.");
    } finally {
      setLoading("idle");
    }
  }

  async function onProposeTradeCreditFromScreen(payload: ProposeTradeCreditPayload) {
    if (!session) return;
    setLoading("tradecredit");
    setMessage(null);
    try {
      const created = await proposeTradeCreditAgreement(session.tokens.accessToken, {
        ...payload,
        dueAt: new Date(payload.dueAt).toISOString(),
      });
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setMessage(
        created.agreement.whatsappInviteSentAt
          ? "Trade credit agreement proposed and a WhatsApp invite was sent to the buyer."
          : "Trade credit agreement proposed. Awaiting the buyer's response."
      );
    } finally {
      setLoading("idle");
    }
  }

  async function onRespondToP2PAgreement(agreementId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) {
      return;
    }

    setLoading("p2p");
    setMessage(null);

    try {
      await respondToP2PAgreement(session.tokens.accessToken, agreementId, status);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setMessage(status === "ACCEPTED" ? "Agreement accepted. Funds disbursed to your wallet." : "Agreement declined.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to respond to agreement.");
    } finally {
      setLoading("idle");
    }
  }

  async function onCancelP2PAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setLoading("p2p");
    setMessage(null);

    try {
      await cancelP2PAgreement(session.tokens.accessToken, agreementId);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setMessage("Agreement cancelled.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to cancel agreement.");
    } finally {
      setLoading("idle");
    }
  }

  async function onRepayP2PAgreement(agreementId: string) {
    if (!session || !p2pRepaymentAmount || Number(p2pRepaymentAmount) <= 0) {
      setMessage("Enter a valid repayment amount.");
      return;
    }

    setLoading("p2p");
    setMessage(null);

    try {
      await repayP2PAgreement(session.tokens.accessToken, agreementId, Number(p2pRepaymentAmount));
      setP2pRepaymentAmount("");
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setMessage("Repayment recorded.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to make repayment.");
    } finally {
      setLoading("idle");
    }
  }

  async function onEvaluateP2PAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setLoading("p2p");
    setMessage(null);

    try {
      await evaluateP2PAgreement(session.tokens.accessToken, agreementId);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      setMessage("Agreement evaluated.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to evaluate agreement.");
    } finally {
      setLoading("idle");
    }
  }

  async function onConsentToJoinGroup() {
    if (!session || !selectedGroup) {
      return;
    }

    setLoading("group");
    setMessage(null);

    try {
      await consentToJoinGroup(session.tokens.accessToken, selectedGroup.id, "assist-mobile-v1", joinAdminFeeMode);
      setSelectedGroupDetail(await getGroupDetail(session.tokens.accessToken, selectedGroup.id));
      setMessage("Consent saved. You can now join if all requirements are met.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to save join consent.");
    } finally {
      setLoading("idle");
    }
  }

  async function onJoinSelectedGroup() {
    if (!session || !selectedGroup) {
      return;
    }

    setLoading("group");
    setMessage(null);

    try {
      await joinGroup(session.tokens.accessToken, selectedGroup.id);
      await loadDashboard(session.tokens.accessToken, selectedGroup.id);
      setMessage("You joined the group.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to join group.");
    } finally {
      setLoading("idle");
    }
  }

  async function onRequestToJoinSelectedGroup() {
    if (!session || !selectedGroup) {
      return;
    }

    setLoading("group");
    setMessage(null);

    try {
      await requestToJoinGroup(session.tokens.accessToken, selectedGroup.id, joinMessage);
      setSelectedGroupDetail(await getGroupDetail(session.tokens.accessToken, selectedGroup.id));
      setMessage("Join request sent for admin review.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to request group access.");
    } finally {
      setLoading("idle");
    }
  }

  async function onCreateMobileGroup() {
    if (!session) {
      return;
    }

    const contributionAmount = Number(newContributionAmount);
    const memberCap = Number(newMemberCap);
    const adminFeeAmount = newAdminFeeEnabled ? Number(newAdminFeeAmount) : 0;

    if (!newGroupName.trim() || !Number.isFinite(contributionAmount) || !Number.isFinite(memberCap) || !Number.isFinite(adminFeeAmount)) {
      setMessage("Enter a valid group name, contribution amount, member cap, and admin fee.");
      return;
    }

    setLoading("createGroup");
    setMessage(null);

    try {
      const response = await createGroup(session.tokens.accessToken, {
        adminFeeAmount,
        adminFeeEnabled: newAdminFeeEnabled,
        collectionMethod: "WALLET",
        contributionAmount,
        contributionFrequency: "MONTHLY",
        description: "Created from Assist NG mobile.",
        enforcementMode: "STANDARD",
        memberCap,
        name: newGroupName.trim(),
        payoutMethod: "ROTATIONAL",
        trustTier: "STANDARD",
        visibility: "PUBLIC"
      });
      await loadDashboard(session.tokens.accessToken, response.group.id);
      setMessage("Group created. You are the group admin and an active member.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to create group.");
    } finally {
      setLoading("idle");
    }
  }

  async function onStartSelectedGroup() {
    if (!session || !selectedGroup) {
      return;
    }

    setLoading("admin");
    setMessage(null);

    try {
      await startGroup(session.tokens.accessToken, selectedGroup.id);
      await loadDashboard(session.tokens.accessToken, selectedGroup.id);
      setMessage("Group started. Cycle 1 is ready for members.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to start group.");
    } finally {
      setLoading("idle");
    }
  }

  async function onPay(cycleId: string) {
    if (!session || !selectedGroup) {
      return;
    }

    setLoading("pay");
    setMessage(null);

    try {
      const payment = await payContribution(session.tokens.accessToken, cycleId);
      const [nextCycles, nextScore] = await Promise.all([
        listGroupCycles(session.tokens.accessToken, selectedGroup.id),
        getMyAssistScore(session.tokens.accessToken),
        loadNotifications(session.tokens.accessToken)
      ]);
      setLastPayment(payment);
      setCycles(nextCycles.cycles);
      setAssistScore(nextScore);
      setMessage(payment.nextStep === "PROCESS_PAYOUT" ? "Contribution paid. Cycle is ready for payout." : "Contribution payment recorded.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to pay contribution.");
    } finally {
      setLoading("idle");
    }
  }

  async function onCastVote(proposalId: string, vote: "APPROVE" | "REJECT") {
    if (!session || !selectedGroup) {
      return;
    }

    setLoading("vote");
    setMessage(null);

    try {
      const result = await castGovernanceVote(session.tokens.accessToken, proposalId, vote);
      const [nextGovernance, nextCycles, nextDetail] = await Promise.all([
        listGovernanceProposals(session.tokens.accessToken, selectedGroup.id),
        listGroupCycles(session.tokens.accessToken, selectedGroup.id),
        getGroupDetail(session.tokens.accessToken, selectedGroup.id)
      ]);
      setGovernanceProposals(nextGovernance);
      setCycles(nextCycles.cycles);
      setSelectedGroupDetail(nextDetail);
      setMessage(
        result.proposal.state === "OPEN"
          ? "Vote recorded."
          : `Vote recorded. Proposal ${result.proposal.state.toLowerCase()}.`
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to cast vote.");
    } finally {
      setLoading("idle");
    }
  }

  async function loadDashboard(accessToken: string, preferredGroupId?: string) {
    const [
      nextGroups,
      nextScore,
      nextNotifications,
      nextPreference,
      nextWallet,
      nextWalletTransactions,
      nextVerificationStatus,
      nextCooperatives,
      nextMyCooperativeInvitations,
      nextMyReports,
      nextMyP2PAgreements,
      nextMyTradeCreditAgreements
    ] = await Promise.all([
      listGroups(accessToken),
      getMyAssistScore(accessToken),
      getNotifications(accessToken),
      getNotificationPreference(accessToken),
      getWallet(accessToken),
      getWalletTransactions(accessToken),
      getVerificationStatus(accessToken),
      listCooperatives(accessToken),
      listMyCooperativeInvitations(accessToken),
      listMyReports(accessToken),
      listMyP2PAgreements(accessToken),
      listMyTradeCreditAgreements(accessToken).catch(() => ({ agreements: [] as PublicTradeCreditAgreement[] }))
    ]);
    setCooperatives(nextCooperatives);
    setMyCooperativeInvitations(nextMyCooperativeInvitations);
    setMyReports(nextMyReports);
    setMyP2PAgreements(nextMyP2PAgreements);
    setMyTradeCreditAgreements(nextMyTradeCreditAgreements);
    if (nextCooperatives.cooperatives[0]) {
      setSelectedCooperative(await getCooperativeDetail(accessToken, nextCooperatives.cooperatives[0].id));
    }
    const nextSelectedGroup =
      nextGroups.groups.find((group) => group.id === preferredGroupId) ??
      nextGroups.groups.find((group) => group.status === "ACTIVE") ??
      nextGroups.groups[0] ??
      null;
    const [nextDetail, nextCycles, nextGovernance] = nextSelectedGroup
      ? await Promise.all([
          getGroupDetail(accessToken, nextSelectedGroup.id),
          listGroupCycles(accessToken, nextSelectedGroup.id),
          listGovernanceProposals(accessToken, nextSelectedGroup.id)
        ])
      : [null, { cycles: [] }, { proposals: [] }];

    setGroups(nextGroups.groups);
    setSelectedGroup(nextSelectedGroup);
    setSelectedGroupDetail(nextDetail);
    setCycles(nextCycles.cycles);
    setGovernanceProposals(nextGovernance);
    setAssistScore(nextScore);
    setWallet(nextWallet);
    setWalletTransactions(nextWalletTransactions);
    setVerificationStatus(nextVerificationStatus);
    setIdentity(nextVerificationStatus.verification?.identityVerified
      ? {
          nextStep: "JOIN_GROUPS",
          storedSensitiveData: { bvn: false, nin: false },
          verification: {
            identityVerified: true,
            selfieReference: nextVerificationStatus.verification.selfieReference
          }
        }
      : null);
    setNotifications(nextNotifications);
    setNotificationPreference(nextPreference.preference);
  }

  async function loadNotifications(accessToken: string) {
    const nextNotifications = await getNotifications(accessToken);
    setNotifications(nextNotifications);
    setSelectedNotification((current) =>
      current
        ? nextNotifications.notifications.find((notification) => notification.id === current.id) ?? null
        : null
    );
    return nextNotifications;
  }

  async function onMarkNotificationRead(notificationId: string) {
    if (!session) {
      return;
    }

    setLoading("notification");
    setMessage(null);

    try {
      const response = await markNotificationRead(session.tokens.accessToken, notificationId);
      setSelectedNotification(response.notification);
      await loadNotifications(session.tokens.accessToken);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to mark notification read.");
    } finally {
      setLoading("idle");
    }
  }

  async function onToggleNotificationPreference(
    key: "emailEnabled" | "inAppEnabled" | "pushEnabled" | "smsEnabled"
  ) {
    if (!session || !notificationPreference) {
      return;
    }

    setLoading("preference");
    setMessage(null);

    try {
      const nextPreference = await updateNotificationPreference(session.tokens.accessToken, {
        [key]: !notificationPreference[key]
      });
      setNotificationPreference(nextPreference.preference);
      setMessage("Notification preferences updated.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to update notification preferences.");
    } finally {
      setLoading("idle");
    }
  }

  function onSignOut() {
    setSession(null);
    setMobileTab("home");
    setMobileMenuOpen(false);
    setGroups([]);
    setSelectedGroup(null);
    setSelectedGroupDetail(null);
    setCycles([]);
    setLastPayment(null);
    setAssistScore(null);
    setWallet(null);
    setIdentity(null);
    setVerificationStatus(null);
    setNotifications({ notifications: [], unreadCount: 0 });
    setNotificationPreference(null);
    setSelectedNotification(null);
    setMessage(null);
  }

  const currentCycle =
    cycles.find((cycle) =>
      ["COLLECTING", "GRACE", "NEEDS_ATTENTION", "READY_TO_PAY", "PAYOUT_PENDING"].includes(cycle.state)
    ) ??
    cycles.find((cycle) => cycle.state === "PAID") ??
    null;
  const primaryMobileTabs = session ? mobileTabsForRole(session.user.role) : [];
  const overflowMobileTabs = session ? mobileOverflowFor(session.user.role) : [];

  function onSelectMobileTab(tab: MobileTab) {
    setMobileTab(tab);
    setMobileMenuOpen(false);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboard}
      >
        <ScrollView contentContainerStyle={styles.container}>
          {!session ? (
            <View style={styles.header}>
              <Text style={styles.eyebrow}>ASSIST NG</Text>
              <Text style={styles.title}>
                <Text style={styles.titleStatic}>Build, Verify, Trust, Before{"\n"}</Text>
                <Text style={styles.titleEnding}>{HEADLINE_ENDINGS[headlineIndex]}</Text>
              </Text>
              <Text style={styles.body}>
                Trust as a Service for personal lending, cooperatives management, business credit management, and payments.
              </Text>
            </View>
          ) : null}

          {session ? (
            <>
              <View style={styles.greetingRow}>
                <Text style={styles.greetingHello}>{greetingForNow()},</Text>
                <Text style={styles.greetingName}>{session.user.firstName || session.user.lastName || "there"}</Text>
              </View>
              <View style={styles.toolbar}>
                <Pressable
                  accessibilityLabel="Open menu"
                  accessibilityRole="button"
                  onPress={() => { setMobileMenuOpen((open) => !open); setNotificationsOpen(false); }}
                  style={styles.mobileHamburger}
                >
                  <Text style={styles.mobileHamburgerIcon}>{mobileMenuOpen ? "✕" : "≡"}</Text>
                </Pressable>
                <View style={{ flex: 1, paddingHorizontal: 12 }}>
                  <Text style={styles.toolbarLabel}>{accountRoleLabel(session.user.role)}</Text>
                  <Text style={styles.toolbarAccountType}>{session.user.email}</Text>
                </View>
                <Pressable
                  accessibilityLabel={`Notifications, ${notifications.unreadCount} unread`}
                  accessibilityRole="button"
                  onPress={() => { setNotificationsOpen((open) => !open); setMobileMenuOpen(false); }}
                  style={styles.notifBell}
                >
                  <Text style={styles.notifBellIcon}>{notificationsOpen ? "✕" : "🔔"}</Text>
                  {notifications.unreadCount > 0 && !notificationsOpen ? (
                    <View style={styles.notifBellBadge}>
                      <Text style={styles.notifBellBadgeText}>
                        {notifications.unreadCount > 9 ? "9+" : String(notifications.unreadCount)}
                      </Text>
                    </View>
                  ) : null}
                </Pressable>
              </View>

              {notificationsOpen ? (
                <View style={styles.notifPanel}>
                  <View style={styles.notifPanelHead}>
                    <Text style={styles.notifPanelTitle}>Notifications</Text>
                    {notifications.unreadCount > 0 ? (
                      <View style={styles.notifUnreadPill}>
                        <Text style={styles.notifUnreadPillText}>{notifications.unreadCount} unread</Text>
                      </View>
                    ) : null}
                  </View>
                  {notifications.notifications.length === 0 ? (
                    <View style={styles.notifEmpty}>
                      <Text style={styles.notifEmptyIcon}>🔕</Text>
                      <Text style={styles.notifEmptyTitle}>You're all caught up</Text>
                      <Text style={styles.notifEmptyBody}>New notifications will appear here.</Text>
                    </View>
                  ) : (
                    notifications.notifications.slice(0, 8).map((notification) => {
                      const tone = notificationTone(notification.type);
                      const badge = catBadgeStyle(tone);
                      const isUnread = !notification.readAt;
                      return (
                        <Pressable
                          accessibilityRole="button"
                          key={notification.id}
                          onPress={() => {
                            if (isUnread) onMarkNotificationRead(notification.id);
                          }}
                          style={[styles.notifRow, isUnread && styles.notifRowUnread]}
                        >
                          <View style={[styles.catBadge, { backgroundColor: badge.backgroundColor }]}>
                            <Text style={{ color: badge.color, fontSize: 14, fontWeight: "800" }}>
                              {notificationIcon(tone)}
                            </Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.notifRowTitle}>{notification.title || notification.type}</Text>
                            {notification.body ? (
                              <Text style={styles.notifRowBody} numberOfLines={2}>
                                {notification.body}
                              </Text>
                            ) : null}
                            <Text style={styles.notifRowTime}>
                              {new Date(notification.createdAt).toLocaleString()}
                            </Text>
                          </View>
                          {isUnread ? <View style={styles.notifRowDot} /> : null}
                        </Pressable>
                      );
                    })
                  )}
                </View>
              ) : null}
              {mobileMenuOpen ? (
                <MobileOverflowMenu
                  activeTab={mobileTab}
                  onSelectTab={onSelectMobileTab}
                  tabs={overflowMobileTabs}
                />
              ) : null}

              {mobileTab === "profile" ? (
                <>
              <OnboardingCard
                address={address}
                bvn={bvn}
                city={city}
                dateOfBirth={dateOfBirth}
                depositAmount={depositAmount}
                walletTransactions={walletTransactions}
                disabled={loading !== "idle"}
                identity={identity}
                isCreatingWallet={loading === "wallet"}
                isDepositing={loading === "deposit"}
                isWithdrawing={loading === "withdraw"}
                isVerifyingIdentity={loading === "identity"}
                lga={lga}
                nin={nin}
                onCreateWallet={onCreateWallet}
                onDeposit={onDeposit}
                onWithdraw={onWithdraw}
                onVerifyIdentity={onVerifyIdentity}
                selfieReference={selfieReference}
                setAddress={setAddress}
                setBvn={setBvn}
                setCity={setCity}
                setDateOfBirth={setDateOfBirth}
                setDepositAmount={setDepositAmount}
                setWithdrawAmount={setWithdrawAmount}
                setLga={setLga}
                setNin={setNin}
                setSelfieReference={setSelfieReference}
                setStateName={setStateName}
                stateName={stateName}
                verificationStatus={verificationStatus}
                wallet={wallet}
                withdrawAmount={withdrawAmount}
              />

              <ScoreCard score={assistScore} />

              <NotificationsCard
                disabled={loading !== "idle"}
                notifications={notifications}
                onMarkRead={onMarkNotificationRead}
                onSelect={setSelectedNotification}
                onCloseDetail={() => setSelectedNotification(null)}
                selectedNotification={selectedNotification}
              />

              <NotificationPreferencesCard
                disabled={loading !== "idle"}
                preference={notificationPreference}
                onToggle={onToggleNotificationPreference}
              />
                </>
              ) : null}

              {mobileTab === "groups" ? (
                <>
              <View style={styles.mobileIntroBanner}>
                <View style={styles.mobileIntroIcon}><Text style={styles.mobileIntroIconText}>◉</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.mobileIntroTitle}>Save together with people you trust</Text>
                  <Text style={styles.mobileIntroBody}>
                    Family, friends, church members, market traders — pool money for rotating contribution cycles
                    (esusu), occasions, or any shared purpose.
                  </Text>
                </View>
              </View>

              {!groupCreateOpen ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setGroupCreateOpen(true)}
                  style={styles.groupsCreateHero}
                >
                  <View style={styles.groupsCreateHeroDeco}>
                    <Text style={styles.groupsCreateHeroDecoText}>◉</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.groupsCreateHeroEyebrow}>FOR YOUR CIRCLE</Text>
                    <Text style={styles.groupsCreateHeroTitle}>Start a contribution group</Text>
                    <Text style={styles.groupsCreateHeroBody}>
                      Set the amount, frequency, and members. ASSIST handles schedule and payouts.
                    </Text>
                    <View style={styles.groupsCreateHeroCta}>
                      <Text style={styles.groupsCreateHeroCtaText}>Create a group</Text>
                    </View>
                  </View>
                </Pressable>
              ) : (
                <View>
                  <View style={styles.groupsCreateOpenHead}>
                    <Text style={styles.mobileIntroTitle}>New group</Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setGroupCreateOpen(false)}
                      style={styles.walletActionClose}
                    >
                      <Text style={styles.walletActionCloseText}>✕</Text>
                    </Pressable>
                  </View>
                  <CreateGroupCard
                    adminFeeAmount={newAdminFeeAmount}
                    adminFeeEnabled={newAdminFeeEnabled}
                    contributionAmount={newContributionAmount}
                    disabled={loading !== "idle"}
                    groupName={newGroupName}
                    isSubmitting={loading === "createGroup"}
                    memberCap={newMemberCap}
                    onCreate={onCreateMobileGroup}
                    setAdminFeeAmount={setNewAdminFeeAmount}
                    setAdminFeeEnabled={setNewAdminFeeEnabled}
                    setContributionAmount={setNewContributionAmount}
                    setGroupName={setNewGroupName}
                    setMemberCap={setNewMemberCap}
                  />
                </View>
              )}

              <GroupsCard
                disabled={loading !== "idle"}
                groups={groups}
                isSubmitting={loading === "group"}
                joinMessage={joinMessage}
                joinAdminFeeMode={joinAdminFeeMode}
                onConsent={onConsentToJoinGroup}
                onJoin={onJoinSelectedGroup}
                onRefresh={onRefresh}
                onRequestJoin={onRequestToJoinSelectedGroup}
                onSelect={onSelectGroup}
                selectedGroup={selectedGroup}
                selectedGroupDetail={selectedGroupDetail}
                setJoinMessage={setJoinMessage}
                setJoinAdminFeeMode={setJoinAdminFeeMode}
              />

              <CooperativesCard
                cooperatives={cooperatives.cooperatives}
                currentUserId={session.user.id}
                disabled={loading !== "idle"}
                governanceReason={governanceReason}
                inviteEmail={inviteCooperativeEmail}
                isSubmitting={loading === "cooperative"}
                legalName={newCooperativeLegalName}
                myInvitations={myCooperativeInvitations.invitations}
                name={newCooperativeName}
                onCastVote={onCastCooperativeProposalVote}
                onCreate={onCreateCooperative}
                onInvite={onInviteCooperativeMember}
                onPromote={onPromoteCooperativeMember}
                onProposeDemotion={onProposeCooperativeDemotion}
                onProposeRemoval={onProposeCooperativeRemoval}
                onRespondToInvitation={onRespondToCooperativeInvitation}
                onSelect={onSelectCooperative}
                proposals={cooperativeProposals.proposals}
                registrationCertificateReference={newCooperativeCertificateReference}
                registrationNumber={newCooperativeRegistrationNumber}
                selectedCooperative={selectedCooperative}
                setGovernanceReason={setGovernanceReason}
                setInviteEmail={setInviteCooperativeEmail}
                setLegalName={setNewCooperativeLegalName}
                setName={setNewCooperativeName}
                setRegistrationCertificateReference={setNewCooperativeCertificateReference}
                setRegistrationNumber={setNewCooperativeRegistrationNumber}
                setTin={setNewCooperativeTin}
                tin={newCooperativeTin}
              />
                </>
              ) : null}

              {mobileTab === "trust" ? (
                <>
              <ScoreCard score={assistScore} />
              <TrustExplainerAccordion />
                </>
              ) : null}

              {mobileTab === "reports" ? (
                <ReportsCard
                  category={reportCategory}
                  description={reportDescription}
                  disabled={loading !== "idle"}
                  isSubmitting={loading === "report"}
                  myReports={myReports.reports}
                  onFile={onFileReport}
                  setCategory={setReportCategory}
                  setDescription={setReportDescription}
                />
              ) : null}

              {mobileTab === "lending" ? (
                <P2PLoansCard
                  agreements={myP2PAgreements.agreements}
                  borrowerEmail={p2pBorrowerEmail}
                  borrowerPhone={p2pBorrowerPhone}
                  borrowerWhatsappOptIn={p2pBorrowerWhatsappOptIn}
                  currentUserId={session.user.id}
                  disabled={loading !== "idle"}
                  dueAt={p2pDueAt}
                  interestAmount={p2pInterestAmount}
                  isSubmitting={loading === "p2p"}
                  onCancel={onCancelP2PAgreement}
                  onEvaluate={onEvaluateP2PAgreement}
                  onPropose={onProposeP2PAgreement}
                  onRepay={onRepayP2PAgreement}
                  onRespond={onRespondToP2PAgreement}
                  principalAmount={p2pPrincipalAmount}
                  purpose={p2pPurpose}
                  repaymentAmount={p2pRepaymentAmount}
                  setBorrowerEmail={setP2pBorrowerEmail}
                  setBorrowerPhone={setP2pBorrowerPhone}
                  setBorrowerWhatsappOptIn={setP2pBorrowerWhatsappOptIn}
                  setDueAt={setP2pDueAt}
                  setInterestAmount={setP2pInterestAmount}
                  setPrincipalAmount={setP2pPrincipalAmount}
                  setPurpose={setP2pPurpose}
                  setRepaymentAmount={setP2pRepaymentAmount}
                />
              ) : null}

              {mobileTab === "invoice" ? (
                <InvoiceScreen
                  businessName={`${session.user.firstName} ${session.user.lastName}`.trim()}
                  onSetupTradeCredit={(payload) => {
                    setTradeCreditPrefill({ ...payload, nonce: Date.now() });
                    onSelectMobileTab("tradecredit");
                  }}
                />
              ) : null}

              {mobileTab === "tradecredit" ? (
                <TradeCreditScreen
                  agreements={myTradeCreditAgreements.agreements}
                  currentUserId={session.user.id}
                  isProposing={loading === "tradecredit"}
                  onPropose={onProposeTradeCreditFromScreen}
                  prefill={tradeCreditPrefill}
                />
              ) : null}

              {mobileTab === "wallet" ? (
                <ExtractedWalletScreen
                  balance={wallet?.wallet?.balance ?? 0}
                  depositAmount={depositAmount}
                  hasWallet={Boolean(wallet?.wallet)}
                  isCreating={loading === "wallet"}
                  isDepositing={loading === "deposit"}
                  isWithdrawing={loading === "withdraw"}
                  onCreateWallet={onCreateWallet}
                  onDeposit={onDeposit}
                  onWithdraw={onWithdraw}
                  setDepositAmount={setDepositAmount}
                  setWithdrawAmount={setWithdrawAmount}
                  transactions={walletTransactions.transactions}
                  withdrawAmount={withdrawAmount}
                />
              ) : null}

              {mobileTab === "settings" ? (
                <View>
                  <View style={styles.card}>
                    <Text style={styles.cardKicker}>Account</Text>
                    <Text style={styles.cardTitle}>
                      {session.user.firstName} {session.user.lastName}
                    </Text>
                    <View style={styles.settingsMetaRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.settingsMetaLabel}>EMAIL</Text>
                        <Text style={styles.settingsMetaValue}>{session.user.email}</Text>
                      </View>
                    </View>
                    <View style={styles.settingsMetaRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.settingsMetaLabel}>PHONE</Text>
                        <Text style={styles.settingsMetaValue}>{session.user.phone}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.settingsMetaLabel}>VERIFICATION</Text>
                        <Text style={styles.settingsMetaValue}>{session.user.verificationLevel}</Text>
                      </View>
                    </View>
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardKicker}>Notifications</Text>
                    <Text style={styles.cardTitle}>Delivery channels</Text>
                    <Text style={styles.body}>Choose how ASSIST reaches you for reminders, payouts, and alerts.</Text>
                    {notificationPreference ? (
                      (
                        [
                          ["inAppEnabled", "In-app", "Alerts inside this app", "software"],
                          ["emailEnabled", "Email", "Sent to your registered email", "office"],
                          ["smsEnabled", "SMS", "Text messages to your phone", "health"],
                          ["pushEnabled", "Push", "Device push notifications", "food"],
                        ] as const
                      ).map(([key, label, hint, tone]) => {
                        const enabled = notificationPreference[key];
                        const badge = catBadgeStyle(tone);
                        return (
                          <Pressable
                            accessibilityRole="switch"
                            accessibilityState={{ checked: enabled }}
                            disabled={loading === "preference"}
                            key={key}
                            onPress={() => onToggleNotificationPreference(key)}
                            style={styles.settingsToggleRow}
                          >
                            <View style={[styles.catBadge, { backgroundColor: badge.backgroundColor }]}>
                              <Text style={{ color: badge.color, fontSize: 14, fontWeight: "800" }}>
                                {label.charAt(0)}
                              </Text>
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.settingsToggleLabel}>{label}</Text>
                              <Text style={styles.settingsToggleHint}>{hint}</Text>
                            </View>
                            <View style={[styles.settingsSwitch, enabled && styles.settingsSwitchOn]}>
                              <View style={[styles.settingsSwitchThumb, enabled && styles.settingsSwitchThumbOn]} />
                            </View>
                          </Pressable>
                        );
                      })
                    ) : (
                      <Text style={styles.emptyText}>Preferences are loading…</Text>
                    )}
                  </View>

                  <View style={styles.card}>
                    <Text style={styles.cardKicker}>Manage</Text>
                    {(
                      [
                        ["🔒", "Change password", "Update your sign-in password"],
                        ["👤", "Edit profile", "Name, phone, and contact details"],
                        ["✓", "Verification", "Advance your KYC trust tier"],
                        ["🏦", "Linked bank accounts", "For wallet funding and payouts"],
                        ["🛡", "Privacy & data", "We never store your NIN or BVN"],
                      ] as const
                    ).map(([icon, label, hint]) => (
                      <Pressable
                        accessibilityRole="button"
                        key={label}
                        onPress={() => setMessage(`${label} is coming soon.`)}
                        style={styles.settingsLinkRow}
                      >
                        <Text style={styles.settingsLinkIcon}>{icon}</Text>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.settingsToggleLabel}>{label}</Text>
                          <Text style={styles.settingsToggleHint}>{hint}</Text>
                        </View>
                        <Text style={styles.settingsLinkChevron}>›</Text>
                      </Pressable>
                    ))}
                  </View>

                  <Pressable accessibilityRole="button" onPress={onSignOut} style={styles.settingsSignOut}>
                    <Text style={styles.settingsSignOutText}>Sign out</Text>
                  </Pressable>
                </View>
              ) : null}

              {mobileTab === "support" ? (
                <View style={styles.card}>
                  <Text style={styles.cardKicker}>Support</Text>
                  <Text style={styles.cardTitle}>We're here to help</Text>
                  <Pressable accessibilityRole="button" onPress={() => onSelectMobileTab("reports")} style={styles.supportReportLink}>
                    <Text style={styles.supportReportLinkText}>Have a dispute? File a report ›</Text>
                  </Pressable>
                  <StatusRow label="Email" value="support@assist.ng" />
                  <StatusRow label="WhatsApp" value="+234 800 ASSIST" />
                  <StatusRow label="Hours" value="Mon–Sat, 8am–8pm WAT" />
                </View>
              ) : null}

              {mobileTab === "home" ? (
                <>
              {(() => {
                const hasWallet = Boolean(wallet?.wallet);
                const trustScore = assistScore?.score.score ?? null;
                if (!hasWallet) {
                  return (
                    <AlertBanner
                      body="Your wallet powers contributions, lending repayments, and payouts. It takes a minute."
                      title="Complete your wallet setup"
                      tone="info"
                    />
                  );
                }
                if (trustScore !== null && trustScore < 40) {
                  return (
                    <AlertBanner
                      actionLabel="View steps"
                      body="Complete the next verification level and make contributions on time to raise it."
                      onAction={() => setMobileTab("trust")}
                      title="Your Trust Score is below 40"
                      tone="warning"
                    />
                  );
                }
                if (trustScore !== null && trustScore >= 70) {
                  return (
                    <AlertBanner
                      body={`Your ATS is ${trustScore} / 100. Keep contributions on time to stay above 70.`}
                      title="You're building strong trust"
                      tone="success"
                    />
                  );
                }
                return null;
              })()}
              <WalletHeroCard
                accountType={session.user.role === "GROUP_ADMIN" ? "BUSINESS" : "INDIVIDUAL"}
                balance={wallet?.wallet?.balance ?? 0}
                hasWallet={Boolean(wallet?.wallet)}
                onNavigate={setMobileTab}
              />
              {session.user.role === "GROUP_ADMIN" ? (
                <BusinessDashboardCard assistScore={assistScore} onNavigate={setMobileTab} user={session.user} />
              ) : session.user.role === "COOPERATIVE_ADMIN" ? (
                <CooperativeDashboardCard groups={groups} onNavigate={setMobileTab} user={session.user} />
              ) : (
                <DashboardSummaryCard
                  assistScore={assistScore}
                  groups={groups}
                  identityVerified={Boolean(identity?.verification.identityVerified)}
                  notifications={notifications}
                  onNavigate={setMobileTab}
                  user={session.user}
                />
              )}

              <AdminWorkspaceCard
                disabled={loading !== "idle"}
                groupDetail={selectedGroupDetail}
                isSubmitting={loading === "admin"}
                onStartGroup={onStartSelectedGroup}
                role={session.user.role}
                userId={session.user.id}
              />

              <CycleReadinessCard
                currentCycle={currentCycle}
                cycles={cycles}
                disabled={loading !== "idle"}
                groupDetail={selectedGroupDetail}
                isPaying={loading === "pay"}
                lastPayment={lastPayment}
                onPay={currentCycle ? () => onPay(currentCycle.id) : undefined}
                selectedGroup={selectedGroup}
                userId={session.user.id}
              />

              {cycles.length > 1 ? (
                <View style={styles.card}>
                  <Text style={styles.cardKicker}>Cycle history</Text>
                  {cycles.map((cycle) => (
                    <StatusRow
                      key={cycle.id}
                      label={`Cycle ${cycle.cycleNumber}`}
                      value={`${cycle.state} / NGN ${cycle.collectedTotal.toLocaleString()}`}
                    />
                  ))}
                </View>
              ) : null}

              {governanceProposals.proposals.length ? (
                <View style={styles.card}>
                  <Text style={styles.cardKicker}>Governance votes</Text>
                  {governanceProposals.proposals.map((proposal) => {
                    const memberNames = new Map(
                      (selectedGroupDetail?.members ?? []).map((member) => [member.userId, member.name])
                    );
                    const hasVoted = proposal.votes.some((vote) => vote.userId === session.user.id);
                    const isExit = proposal.type === "MEMBER_EXIT";

                    return (
                      <View key={proposal.id} style={styles.governanceProposal}>
                        <StatusRow label="Type" value={isExit ? "Exceptional exit" : "Payout order change"} />
                        <StatusRow label="Status" value={proposal.state} pill />
                        {isExit ? (
                          <>
                            <StatusRow
                              label="Member"
                              value={proposal.targetUserName ?? memberNames.get(proposal.targetUserId ?? "") ?? proposal.targetUserId ?? ""}
                            />
                            <StatusRow label="Reason" value={proposal.reason ?? ""} />
                          </>
                        ) : (
                          <StatusRow
                            label="Proposed order"
                            value={proposal.proposedOrder.map((userId) => memberNames.get(userId) ?? userId).join(" -> ")}
                          />
                        )}
                        <StatusRow label="Approvals" value={`${proposal.tally.approve}/${proposal.quorumRequired}`} />
                        {proposal.state === "OPEN" ? (
                          <View style={styles.governanceVoteRow}>
                            <Pressable
                              accessibilityRole="button"
                              disabled={loading !== "idle" || hasVoted}
                              onPress={() => onCastVote(proposal.id, "APPROVE")}
                              style={[styles.secondaryButton, (loading !== "idle" || hasVoted) && styles.buttonDisabled]}
                            >
                              <Text style={styles.secondaryButtonText}>
                                {hasVoted ? "Voted" : isExit ? "Continue without member" : "Approve"}
                              </Text>
                            </Pressable>
                            <Pressable
                              accessibilityRole="button"
                              disabled={loading !== "idle" || hasVoted}
                              onPress={() => onCastVote(proposal.id, "REJECT")}
                              style={[styles.secondaryButton, (loading !== "idle" || hasVoted) && styles.buttonDisabled]}
                            >
                              <Text style={styles.secondaryButtonText}>{isExit ? "Terminate group" : "Reject"}</Text>
                            </Pressable>
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </View>
              ) : null}
                </>
              ) : null}
            </>
          ) : (
            <View style={styles.card}>
              {authMode === "login" ? (
                <>
                  <Text style={styles.eyebrow}>WELCOME BACK</Text>
                  <Text style={styles.cardTitle}>Sign in to ASSIST</Text>
                  <Field
                    autoCapitalize="none"
                    keyboardType="email-address"
                    label="Email address"
                    onChangeText={setEmail}
                    placeholder="Enter your email"
                    value={email}
                  />
                  <Field
                    label="Password"
                    onChangeText={setPassword}
                    placeholder="Enter your password"
                    secureTextEntry
                    value={password}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={loading !== "idle"}
                    onPress={onLogin}
                    style={[styles.primaryButton, loading !== "idle" && styles.buttonDisabled]}
                  >
                    {loading === "login" ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Sign in</Text>
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => { setAuthMode("forgot"); setForgotStep("request"); }}
                    style={styles.authFooterLink}
                  >
                    <Text style={styles.authFooterTextStrong}>Forgot password?</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => { setAuthMode("register"); setRegisterStep("type"); }} style={styles.authFooterLink}>
                    <Text style={styles.authFooterText}>
                      New to ASSIST? <Text style={styles.authFooterTextStrong}>Create an account</Text>
                    </Text>
                  </Pressable>
                </>
              ) : null}

              {authMode === "forgot" ? (
                <>
                  <Text style={styles.cardTitle}>
                    {forgotStep === "request" ? "Reset your password" : "Enter your reset code"}
                  </Text>
                  <Text style={styles.body}>
                    {forgotStep === "request"
                      ? "Enter your account email and we'll send you a reset code."
                      : `If an account exists for ${email.trim()}, a reset code is on its way. In this environment any 4+ character code is accepted.`}
                  </Text>
                  {forgotStep === "request" ? (
                    <>
                      <Field
                        autoCapitalize="none"
                        keyboardType="email-address"
                        label="Email"
                        onChangeText={setEmail}
                        value={email}
                      />
                      <Pressable
                        accessibilityRole="button"
                        disabled={loading !== "idle"}
                        onPress={onRequestPasswordReset}
                        style={[styles.primaryButton, loading !== "idle" && styles.buttonDisabled]}
                      >
                        {loading === "login" ? (
                          <ActivityIndicator color="#ffffff" />
                        ) : (
                          <Text style={styles.primaryButtonText}>Send reset code</Text>
                        )}
                      </Pressable>
                    </>
                  ) : (
                    <>
                      <Field label="Reset code" onChangeText={setResetToken} value={resetToken} />
                      <Field
                        label="New password (at least 8 characters)"
                        onChangeText={setResetNewPassword}
                        secureTextEntry
                        value={resetNewPassword}
                      />
                      <Pressable
                        accessibilityRole="button"
                        disabled={loading !== "idle"}
                        onPress={onSubmitPasswordReset}
                        style={[styles.primaryButton, loading !== "idle" && styles.buttonDisabled]}
                      >
                        {loading === "login" ? (
                          <ActivityIndicator color="#ffffff" />
                        ) : (
                          <Text style={styles.primaryButtonText}>Reset password</Text>
                        )}
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => setForgotStep("request")}
                        style={styles.authFooterLink}
                      >
                        <Text style={styles.authFooterText}>Use a different email</Text>
                      </Pressable>
                    </>
                  )}
                  <Pressable accessibilityRole="button" onPress={() => setAuthMode("login")} style={styles.authFooterLink}>
                    <Text style={styles.authFooterText}>
                      Remembered it? <Text style={styles.authFooterTextStrong}>Back to sign in</Text>
                    </Text>
                  </Pressable>
                </>
              ) : null}

              {authMode === "register" && registerStep === "type" ? (
                <>
                  <Text style={[styles.cardTitle, { textAlign: "center" }]}>Join the Trust Network</Text>
                  <AccountTypeCarousel
                    onSelect={setSelectedAccountRole}
                    options={accountRoleOptions}
                    selected={selectedAccountRole}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setRegisterStep("form")}
                    style={styles.primaryButton}
                  >
                    <Text style={styles.primaryButtonText}>Continue</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setAuthMode("login")} style={styles.authFooterLink}>
                    <Text style={styles.authFooterText}>
                      Already have an account? <Text style={styles.authFooterTextStrong}>Log in</Text>
                    </Text>
                  </Pressable>
                </>
              ) : null}

              {authMode === "register" && registerStep === "form" ? (
                <>
                  <Pressable accessibilityRole="button" onPress={() => setRegisterStep("type")} style={styles.authBackChip}>
                    <Text style={styles.authBackChipText}>‹ {accountRoleOptions.find((option) => option.role === selectedAccountRole)?.title} account · Change</Text>
                  </Pressable>
                  <Text style={styles.cardTitle}>Create your account</Text>
                  <Text style={styles.body}>
                    {accountRoleOptions.find((option) => option.role === selectedAccountRole)?.description}
                  </Text>
                  <View style={styles.formGrid}>
                    <Field label="First name" onChangeText={setFirstName} value={firstName} />
                    <Field label="Last name" onChangeText={setLastName} value={lastName} />
                  </View>
                  <Field
                    autoCapitalize="none"
                    keyboardType="email-address"
                    label="Email"
                    onChangeText={setEmail}
                    value={email}
                  />
                  <Field
                    keyboardType="phone-pad"
                    label="Phone"
                    onChangeText={setPhone}
                    value={phone}
                  />
                  <Field
                    label="Password"
                    onChangeText={setPassword}
                    secureTextEntry
                    value={password}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={loading !== "idle"}
                    onPress={onRegister}
                    style={[styles.primaryButton, loading !== "idle" && styles.buttonDisabled]}
                  >
                    {loading === "register" ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Create account</Text>
                    )}
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => setAuthMode("login")} style={styles.authFooterLink}>
                    <Text style={styles.authFooterText}>
                      Already have an account? <Text style={styles.authFooterTextStrong}>Log in</Text>
                    </Text>
                  </Pressable>
                </>
              ) : null}

              {authMode === "verify" ? (
                <>
                  <Text style={styles.cardTitle}>Verify account</Text>
                  {registeredUser ? (
                    <View style={styles.verificationSummary}>
                      <StatusRow label="Email" value={registeredUser.emailVerified ? "Verified" : "Pending"} />
                      <StatusRow label="Phone" value={registeredUser.phoneVerified ? "Verified" : "Pending"} />
                      <StatusRow label="Next" value={nextVerificationStep ?? "VERIFY_EMAIL_AND_PHONE"} />
                    </View>
                  ) : null}
                  <Field
                    autoCapitalize="none"
                    keyboardType="email-address"
                    label="Email"
                    onChangeText={setEmail}
                    value={email}
                  />
                  <Field
                    keyboardType="phone-pad"
                    label="Phone"
                    onChangeText={setPhone}
                    value={phone}
                  />
                  <Field
                    label="Token / OTP"
                    onChangeText={setVerificationToken}
                    value={verificationToken}
                  />
                  <View style={styles.formGrid}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={loading !== "idle"}
                      onPress={onVerifyEmail}
                      style={[styles.secondaryButton, loading !== "idle" && styles.buttonDisabled]}
                    >
                      <Text style={styles.secondaryButtonText}>Verify email</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={loading !== "idle"}
                      onPress={onVerifyPhone}
                      style={[styles.secondaryButton, loading !== "idle" && styles.buttonDisabled]}
                    >
                      <Text style={styles.secondaryButtonText}>Verify phone</Text>
                    </Pressable>
                  </View>
                  {nextVerificationStep === "CREATE_WALLET" ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={loading !== "idle"}
                      onPress={() => setAuthMode("login")}
                      style={[styles.primaryButton, loading !== "idle" && styles.buttonDisabled]}
                    >
                      <Text style={styles.primaryButtonText}>Continue to sign in</Text>
                    </Pressable>
                  ) : null}
                </>
              ) : null}
            </View>
          )}

          {message ? <Text style={styles.message}>{message}</Text> : null}
        </ScrollView>
      </KeyboardAvoidingView>
      {session ? (
        <MobileTabBar activeTab={mobileTab} onSelectTab={onSelectMobileTab} tabs={primaryMobileTabs} />
      ) : null}
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

function AccountTypeCarousel({
  options,
  selected,
  onSelect
}: {
  options: typeof accountRoleOptions;
  selected: AccountRole;
  onSelect: (role: AccountRole) => void;
}) {
  const listRef = useRef<FlatList<(typeof accountRoleOptions)[number]>>(null);
  const cardWidth = Dimensions.get("window").width - 40; // 20px container padding each side
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, options.findIndex((option) => option.role === selected))
  );

  function onMomentumScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const offsetX = event.nativeEvent.contentOffset.x;
    const index = Math.round(offsetX / cardWidth);
    const clamped = Math.max(0, Math.min(options.length - 1, index));
    setActiveIndex(clamped);
    onSelect(options[clamped].role);
  }

  function jumpTo(index: number) {
    listRef.current?.scrollToOffset({ offset: index * cardWidth, animated: true });
    setActiveIndex(index);
    onSelect(options[index].role);
  }

  return (
    <View>
      <FlatList
        ref={listRef}
        data={options}
        decelerationRate="fast"
        getItemLayout={(_, index) => ({ length: cardWidth, offset: cardWidth * index, index })}
        horizontal
        keyExtractor={(option) => option.role}
        onMomentumScrollEnd={onMomentumScrollEnd}
        renderItem={({ item, index }) => {
          const isActive = activeIndex === index;
          return (
            <Pressable
              accessibilityRole="button"
              onPress={() => jumpTo(index)}
              style={{ width: cardWidth, paddingHorizontal: 8, opacity: isActive ? 1 : 0.55, transform: [{ scale: isActive ? 1 : 0.92 }] }}
            >
              <View style={[styles.accountTypeCard, isActive && styles.accountTypeCardActive]}>
                <View style={[styles.accountTypeIcon, isActive && styles.accountTypeIconActive]}>
                  <Text style={styles.accountTypeIconText}>{item.symbol}</Text>
                </View>
                <Text style={styles.accountTypeTitle}>{item.title}</Text>
                <Text style={styles.accountTypeDescription}>{item.description}</Text>
              </View>
            </Pressable>
          );
        }}
        showsHorizontalScrollIndicator={false}
        snapToInterval={cardWidth}
        style={styles.accountTypeCarousel}
      />
      <View style={styles.accountTypeDots}>
        {options.map((option, index) => (
          <Pressable
            accessibilityLabel={`Show ${option.title}`}
            accessibilityRole="button"
            key={option.role}
            onPress={() => jumpTo(index)}
            style={[styles.accountTypeDot, index === activeIndex && styles.accountTypeDotActive]}
          />
        ))}
      </View>
    </View>
  );
}

function AuthModeButton({
  active,
  label,
  onPress
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.segmentedButton, active && styles.segmentedButtonActive]}
    >
      <Text style={[styles.segmentedButtonText, active && styles.segmentedButtonTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function AlertBanner({
  tone = "warning",
  title,
  body,
  actionLabel,
  onAction,
  icon,
}: {
  tone?: "warning" | "danger" | "success" | "info";
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: string;
}) {
  const palette = {
    warning: {
      bg: theme.warningContainer,
      accent: theme.warning,
      onContainer: theme.onWarningContainer,
      onAccent: theme.onWarning,
      icon: icon ?? "⚠",
    },
    danger: {
      bg: theme.dangerContainer,
      accent: theme.danger,
      onContainer: theme.onDangerContainer,
      onAccent: theme.onPrimary,
      icon: icon ?? "!",
    },
    success: {
      bg: theme.successContainer,
      accent: theme.success,
      onContainer: theme.onSuccessContainer,
      onAccent: theme.onSuccess,
      icon: icon ?? "✓",
    },
    info: {
      bg: theme.infoContainer,
      accent: theme.info,
      onContainer: theme.onInfoContainer,
      onAccent: theme.onInfo,
      icon: icon ?? "i",
    },
  }[tone];
  return (
    <View style={[styles.alertBanner, { backgroundColor: palette.bg, borderLeftColor: palette.accent }]}>
      <View style={styles.alertBannerIcon}>
        <Text style={{ color: palette.accent, fontSize: 14, fontWeight: "800" }}>{palette.icon}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[styles.alertBannerTitle, { color: palette.onContainer }]}>{title}</Text>
        <Text style={[styles.alertBannerBody, { color: palette.onContainer }]}>{body}</Text>
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={onAction}
          style={[styles.alertBannerAction, { backgroundColor: palette.accent }]}
        >
          <Text style={{ color: palette.onAccent, fontSize: 12, fontWeight: "800" }}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function WalletHeroCard({
  accountType,
  balance,
  hasWallet,
  onNavigate,
}: {
  accountType: "INDIVIDUAL" | "BUSINESS";
  balance: number;
  hasWallet: boolean;
  onNavigate: (tab: MobileTab) => void;
}) {
  if (!hasWallet) {
    return (
      <View style={styles.walletHeroEmpty}>
        <Text style={styles.walletHeroEmptyEyebrow}>WALLET</Text>
        <Text style={styles.walletHeroEmptyTitle}>Create your ASSIST wallet</Text>
        <Text style={styles.walletHeroEmptyBody}>
          Your wallet powers contributions, lending repayments, and payouts. Setup takes a minute.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => onNavigate("profile")}
          style={[styles.primaryButton, { alignSelf: "flex-start", marginTop: 8 }]}
        >
          <Text style={styles.primaryButtonText}>Create wallet</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View style={styles.walletHero}>
      <Text style={styles.walletHeroEyebrow}>WALLET BALANCE</Text>
      <Text style={styles.walletHeroAmount}>₦{balance.toLocaleString()}</Text>
      <View style={styles.walletHeroActions}>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("wallet")} style={styles.walletHeroPrimaryAction}>
          <Text style={styles.walletHeroPrimaryActionText}>Fund wallet</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("wallet")} style={styles.walletHeroGhostAction}>
          <Text style={styles.walletHeroGhostActionText}>Withdraw</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("wallet")} style={styles.walletHeroGhostAction}>
          <Text style={styles.walletHeroGhostActionText}>History</Text>
        </Pressable>
      </View>
      <Text style={styles.walletHeroFootnote}>
        {accountType === "BUSINESS" ? "Trade settlements and payouts" : "Fund contributions, lending, and payouts"}
      </Text>
    </View>
  );
}

type TradeCreditPrefill = { nonce: number; buyerPhone: string; creditAmount: string; goodsDescription: string };

function invoiceWhatsAppNumber(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return `234${digits.slice(1)}`;
  if (digits.length === 10) return `234${digits}`;
  return digits;
}

function newInvoiceItem(description = "", quantity = "", unitCost = ""): InvoiceItem {
  return { id: Math.random().toString(36).slice(2), description, quantity, unitCost };
}

function buildInvoiceHtml(params: {
  businessName: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: Array<{ description: string; quantity: string; unitCost: string }>;
  totalSold: number;
  amountPaid: number;
  balance: number;
}): string {
  const { businessName, customerName, customerPhone, customerEmail, items, totalSold, amountPaid, balance } = params;
  const rows = items
    .filter((i) => i.description)
    .map((i) => {
      const qty = Number(i.quantity) || 0;
      const cost = Number(i.unitCost) || 0;
      const amount = qty * cost;
      return `<tr><td>${(i.description || "Item").replace(/</g, "&lt;")}</td><td>${qty}</td><td class="amt">NGN ${cost.toLocaleString()}</td><td class="amt">NGN ${amount.toLocaleString()}</td></tr>`;
    })
    .join("");
  const paidRow = amountPaid > 0 ? `<tr class="sub"><td colspan="3">Amount paid</td><td class="amt">NGN ${amountPaid.toLocaleString()}</td></tr>` : "";
  const balanceRow = balance > 0 ? `<tr class="bal"><td colspan="3">Balance owing</td><td class="amt">NGN ${balance.toLocaleString()}</td></tr>` : "";

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
  <style>
    * { font-family: -apple-system, Roboto, Helvetica, sans-serif; color: #0b1f33; }
    body { padding: 32px; }
    .head { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
    .brand { font-size: 22px; font-weight: 800; }
    .sub { color: #526578; font-size: 12px; }
    .badge { background: #003087; color: #fff; padding: 6px 14px; border-radius: 20px; font-size: 12px; font-weight: 900; }
    .meta { border-top: 1px solid #c8d6e5; border-bottom: 1px solid #c8d6e5; padding: 14px 0; margin-bottom: 18px; }
    .lbl { color: #526578; font-size: 10px; font-weight: 800; text-transform: uppercase; margin-bottom: 4px; }
    .val { font-size: 15px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin: 16px 0; }
    th { text-align: left; color: #526578; font-size: 11px; font-weight: 800; text-transform: uppercase; border-bottom: 2px solid #c8d6e5; padding: 8px 0; }
    td { padding: 9px 0; font-size: 13px; border-bottom: 1px solid #eef2f7; }
    .amt { text-align: right; font-weight: 700; }
    tr.sub td { color: #526578; border-bottom: none; padding-top: 8px; }
    tr.bal td { font-size: 16px; font-weight: 800; border-top: 2px solid #0b1f33; border-bottom: none; padding-top: 12px; }
    .note { margin-top: 16px; padding-top: 16px; border-top: 1px solid #c8d6e5; color: #526578; font-size: 12px; }
    .foot { margin-top: 28px; color: #8794a3; font-size: 11px; text-align: center; }
  </style></head><body>
    <div class="head">
      <div><div class="brand">${(businessName || "Your Business").replace(/</g, "&lt;")}</div><div class="sub">Powered by ASSIST NG</div></div>
      <div class="badge">INVOICE</div>
    </div>
    <div class="meta">
      <div><div class="lbl">Bill to</div><div class="val">${(customerName || "Customer").replace(/</g, "&lt;")}</div><div class="sub">${customerPhone || ""}</div>${customerEmail ? `<div class="sub">${customerEmail}</div>` : ""}</div>
      <div><div class="lbl">Date</div><div class="val">${new Date().toLocaleDateString()}</div></div>
    </div>
    <table>
      <tr><th>Description</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit Cost</th><th style="text-align:right">Amount</th></tr>
      ${rows}
      <tr class="sub"><td colspan="3">Total sold</td><td class="amt">NGN ${totalSold.toLocaleString()}</td></tr>
      ${paidRow}
      ${balanceRow}
    </table>
    <div class="note">Thank you for your business. Please arrange payment at your earliest convenience.</div>
    <div class="foot">Generated with ASSIST NG · assist.ng</div>
  </body></html>`;
}

type InvoiceItem = { id: string; description: string; quantity: string; unitCost: string };
type InvoiceMode = "choice" | "scan" | "manual" | "review";

function InvoiceScreen({
  businessName: initialBusinessName,
  onSetupTradeCredit,
}: {
  businessName: string;
  onSetupTradeCredit: (payload: { buyerPhone: string; creditAmount: string; goodsDescription: string }) => void;
}) {
  // Navigation
  const [mode, setMode] = useState<InvoiceMode>("choice");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // OCR extraction
  const [extracting, setExtracting] = useState(false);
  const [ocrConfidence, setOcrConfidence] = useState<"high" | "medium" | "low" | null>(null);

  // Customer info (both paths)
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");

  // Invoice/Receipt items (both paths)
  const [items, setItems] = useState<InvoiceItem[]>([newInvoiceItem()]);
  const [totalSold, setTotalSold] = useState("");
  const [amountPaid, setAmountPaid] = useState("");

  const balance = Math.max(0, (Number(totalSold) || 0) - (Number(amountPaid) || 0));
  const waNumber = invoiceWhatsAppNumber(customerPhone);
  const canCreateTrade = customerName.trim() && waNumber.length >= 11 && balance > 0;

  // Extract invoice data from image using ML Kit OCR
  async function extractAndFillInvoice(imageUri: string) {
    setExtracting(true);
    setFeedback(null);

    try {
      const result = await extractInvoiceFromImage(imageUri);

      if (!result.success) {
        setFeedback(`❌ ${result.error}\n\nPlease enter details manually.`);
        setMode("review");
        setExtracting(false);
        return;
      }

      const extracted = result.data!;
      setOcrConfidence(result.confidence || null);

      // Auto-fill form with extracted data
      if (extracted.customerName) setCustomerName(extracted.customerName);
      if (extracted.customerPhone) setCustomerPhone(extracted.customerPhone);
      if (extracted.totalSold) setTotalSold(extracted.totalSold);
      if (extracted.amountPaid) setAmountPaid(extracted.amountPaid);

      // Add extracted items if found
      if (extracted.items.length > 0) {
        setItems(extracted.items.map((item) => ({ ...item, id: Math.random().toString(36).slice(2) })));
      }

      // Show success message with confidence
      const confidenceEmoji = result.confidence === "high" ? "✅" : result.confidence === "medium" ? "⚠️" : "❓";
      setFeedback(
        `${confidenceEmoji} OCR extraction complete.\n\nReview and edit details below. Fields marked may need your attention.`
      );
      setMode("review");
    } catch (error) {
      setFeedback(
        `⚠️ OCR error: ${error instanceof Error ? error.message : "Unknown error"}\n\nPlease enter details manually.`
      );
      setMode("review");
    } finally {
      setExtracting(false);
    }
  }

  async function captureFromCamera() {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setFeedback("Camera permission needed to scan receipt.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ quality: 0.6 });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      await extractAndFillInvoice(result.assets[0].uri);
    }
  }

  async function pickFromGallery() {
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.6 });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      await extractAndFillInvoice(result.assets[0].uri);
    }
  }

  function updateItem(id: string, patch: Partial<InvoiceItem>) {
    setItems((c) => c.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  function removeItem(id: string) {
    setItems((c) => c.length > 1 ? c.filter((i) => i.id !== id) : c);
  }

  async function generateAndSendPDF() {
    if (!canCreateTrade) {
      setFeedback("Customer name, phone, and balance are required.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const html = buildInvoiceHtml({
        businessName: initialBusinessName,
        customerName,
        customerPhone,
        customerEmail,
        items: items.filter((i) => i.description || i.quantity || i.unitCost),
        totalSold: Number(totalSold) || 0,
        amountPaid: Number(amountPaid) || 0,
        balance,
      });
      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          UTI: "com.adobe.pdf",
          dialogTitle: `Send receipt/invoice to ${customerName}`,
        });
      }
      // After PDF sent, create trade credit
      await createTradeCredit();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Could not generate PDF.");
    } finally {
      setBusy(false);
    }
  }

  async function createTradeCredit() {
    if (!canCreateTrade) return;
    const itemDescriptions = items
      .filter((i) => i.description)
      .map((i) => `${i.description} (${i.quantity || "0"} × ${i.unitCost || "0"})`)
      .join(", ") || "goods sold";
    onSetupTradeCredit({
      buyerPhone: customerPhone,
      creditAmount: String(balance),
      goodsDescription: itemDescriptions,
    });
    resetForm();
  }

  function sendWhatsAppDirect() {
    if (!canCreateTrade) {
      setFeedback("Customer name, phone, and balance are required.");
      return;
    }
    const msg = `${customerName}, you have a balance of NGN ${balance.toLocaleString()} from goods purchased. Please arrange payment.`;
    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
    Linking.openURL(url);
    // Still create trade credit
    createTradeCredit();
  }

  function resetForm() {
    setCustomerName("");
    setCustomerPhone("");
    setCustomerEmail("");
    setItems([newInvoiceItem()]);
    setTotalSold("");
    setAmountPaid("");
    setImageUri(null);
    setMode("choice");
    setFeedback(null);
  }

  return (
    <View>
      <View style={styles.mobileIntroBanner}>
        <View style={styles.mobileIntroIcon}><Text style={styles.mobileIntroIconText}>📄</Text></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.mobileIntroTitle}>Process receipts & invoices</Text>
          <Text style={styles.mobileIntroBody}>
            Scan or enter customer details. Auto-create payment plans & send WhatsApp.
          </Text>
        </View>
      </View>

      {/* CHOICE MODE: Pick scan or manual */}
      {mode === "choice" ? (
        <View>
          <Pressable
            onPress={() => setMode("scan")}
            style={styles.invoiceChoiceButton}
          >
            <Text style={styles.invoiceChoiceIcon}>📸</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.invoiceChoiceTitle}>Scan receipt/invoice</Text>
              <Text style={styles.invoiceChoiceHint}>Take a photo — we'll read the details</Text>
            </View>
            <Text style={styles.invoiceChoiceArrow}>→</Text>
          </Pressable>

          <Pressable
            onPress={() => setMode("manual")}
            style={styles.invoiceChoiceButton}
          >
            <Text style={styles.invoiceChoiceIcon}>✏️</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.invoiceChoiceTitle}>Enter manually</Text>
              <Text style={styles.invoiceChoiceHint}>Fill in customer & amount details</Text>
            </View>
            <Text style={styles.invoiceChoiceArrow}>→</Text>
          </Pressable>
        </View>
      ) : null}

      {/* SCAN MODE: Photo capture + OCR extraction */}
      {mode === "scan" || mode === "review" ? (
        <View>
          {imageUri ? (
            <View style={styles.invoiceCapturePreview}>
              <Image source={{ uri: imageUri }} style={styles.invoiceCaptureImage} />
              {extracting ? (
                <View style={styles.ocrExtractingOverlay}>
                  <ActivityIndicator color={theme.onPrimary} size="large" />
                  <Text style={styles.ocrExtractingText}>Reading invoice...</Text>
                </View>
              ) : null}
              <View style={styles.invoiceCaptureActions}>
                <Pressable onPress={captureFromCamera} disabled={extracting} style={styles.invoiceCaptureAction}>
                  <Text style={styles.invoiceCaptureActionText}>📷 Retake</Text>
                </Pressable>
                <Pressable onPress={pickFromGallery} disabled={extracting} style={styles.invoiceCaptureAction}>
                  <Text style={styles.invoiceCaptureActionText}>📁 Choose</Text>
                </Pressable>
              </View>
              {ocrConfidence ? (
                <View
                  style={[
                    styles.ocrConfidenceBadge,
                    ocrConfidence === "high"
                      ? styles.ocrConfidenceHigh
                      : ocrConfidence === "medium"
                        ? styles.ocrConfidenceMedium
                        : styles.ocrConfidenceLow,
                  ]}
                >
                  <Text style={styles.ocrConfidenceText}>
                    {ocrConfidence === "high" ? "✅ High confidence" : ocrConfidence === "medium" ? "⚠️ Medium confidence" : "❓ Low confidence"}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={styles.invoiceScanCard}>
              <Text style={styles.invoiceScanIcon}>📷</Text>
              <Text style={styles.invoiceScanTitle}>Scan the receipt/invoice</Text>
              <Text style={styles.invoiceScanHint}>Take a clear photo — we'll read it using on-device ML (free, offline)</Text>
              <View style={styles.invoiceCaptureActions}>
                <Pressable onPress={captureFromCamera} style={styles.invoiceScanPrimary} disabled={extracting}>
                  <Text style={styles.invoiceScanPrimaryText}>📷  Take photo</Text>
                </Pressable>
                <Pressable onPress={pickFromGallery} style={styles.invoiceScanSecondary} disabled={extracting}>
                  <Text style={styles.invoiceScanSecondaryText}>Upload file</Text>
                </Pressable>
              </View>
            </View>
          )}

          {feedback ? <AlertBanner title={extracting ? "Extracting..." : "Result"} body={feedback} tone={feedback.includes("❌") ? "danger" : "info"} /> : null}
        </View>
      ) : null}

      {/* MANUAL/REVIEW MODE: Full form (scan path OR manual path) */}
      {(mode === "manual" || mode === "review") && (
        <View>
          <View style={styles.card}>
            <Text style={styles.cardKicker}>Customer information</Text>
            <Field label="Customer name" onChangeText={setCustomerName} value={customerName} />
            <Field
              keyboardType="phone-pad"
              label="WhatsApp phone"
              onChangeText={setCustomerPhone}
              placeholder="+2348012345678"
              value={customerPhone}
            />
            <Field
              label="Email (optional)"
              onChangeText={setCustomerEmail}
              placeholder="customer@example.com"
              value={customerEmail}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardKicker}>Items sold</Text>
            {items.map((item) => (
              <View key={item.id} style={styles.invoiceItemRow}>
                <TextInput
                  onChangeText={(text) => updateItem(item.id, { description: text })}
                  placeholder="Item description"
                  placeholderTextColor={theme.outline}
                  style={[styles.input, { flex: 2 }]}
                  value={item.description}
                />
                <TextInput
                  keyboardType="default"
                  onChangeText={(text) => updateItem(item.id, { quantity: text })}
                  placeholder="Qty"
                  placeholderTextColor={theme.outline}
                  style={[styles.input, { flex: 0.6, marginLeft: 8 }]}
                  value={item.quantity}
                />
                <TextInput
                  keyboardType="default"
                  onChangeText={(text) => updateItem(item.id, { unitCost: text })}
                  placeholder="Cost"
                  placeholderTextColor={theme.outline}
                  style={[styles.input, { flex: 0.6, marginLeft: 8 }]}
                  value={item.unitCost}
                />
                {items.length > 1 ? (
                  <Pressable
                    onPress={() => removeItem(item.id)}
                    style={{ marginLeft: 8, justifyContent: "center" }}
                  >
                    <Text style={{ fontSize: 18, color: theme.danger }}>✕</Text>
                  </Pressable>
                ) : null}
              </View>
            ))}
            <Pressable onPress={() => setItems((c) => [...c, newInvoiceItem()])}>
              <Text style={styles.invoiceAddItem}>+ Add item</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardKicker}>Amount summary</Text>
            <Field
              keyboardType="default"
              label="Total sold (NGN)"
              onChangeText={setTotalSold}
              placeholder="0"
              value={totalSold}
            />
            <Field
              keyboardType="default"
              label="Amount paid (NGN)"
              onChangeText={setAmountPaid}
              placeholder="0"
              value={amountPaid}
            />
            <View style={styles.invoiceBalanceDisplay}>
              <Text style={styles.invoiceBalanceLabel}>Balance owed:</Text>
              <Text style={styles.invoiceBalanceAmount}>NGN {balance.toLocaleString()}</Text>
            </View>
          </View>

          {feedback ? <AlertBanner title="Info" body={feedback} tone="info" /> : null}

          <View style={styles.invoiceActionRow}>
            <Pressable
              disabled={!canCreateTrade || busy}
              onPress={generateAndSendPDF}
              style={[styles.invoiceActionButton, !canCreateTrade && styles.buttonDisabled]}
            >
              {busy ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text style={styles.invoiceActionButtonText}>📄 Generate & Share</Text>
              )}
            </Pressable>
            <Pressable
              disabled={!canCreateTrade}
              onPress={sendWhatsAppDirect}
              style={[styles.invoiceActionSecondary, !canCreateTrade && styles.buttonDisabled]}
            >
              <Text style={[styles.invoiceActionSecondaryText, !canCreateTrade && { opacity: 0.5 }]}>
                📱 Send WhatsApp
              </Text>
            </Pressable>
          </View>

          <Pressable onPress={resetForm} style={{ marginTop: 12, alignItems: "center" }}>
            <Text style={styles.invoiceCancelLink}>← Start over</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

function TradeCreditScreen({
  agreements,
  currentUserId,
  onPropose,
  isProposing,
  prefill,
}: {
  agreements: TradeCreditAgreementsMineListResponse["agreements"];
  currentUserId: string;
  onPropose: (payload: ProposeTradeCreditPayload) => Promise<void>;
  isProposing: boolean;
  prefill?: TradeCreditPrefill | null;
}) {
  type Filter = "all" | "active" | "supplying" | "buying" | "completed";
  const [filter, setFilter] = useState<Filter>("all");
  const [proposeOpen, setProposeOpen] = useState(false);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [goodsDescription, setGoodsDescription] = useState("");
  const [creditAmount, setCreditAmount] = useState("50000");
  const [dueAt, setDueAt] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [agreementExecuted, setAgreementExecuted] = useState(false);

  // When the invoice flow detects a partial payment, it hands off the customer
  // and outstanding balance here — open the propose form pre-filled.
  useEffect(() => {
    if (!prefill) return;
    setGoodsDescription(prefill.goodsDescription);
    setCreditAmount(prefill.creditAmount);
    setBuyerPhone(prefill.buyerPhone);
    setWhatsappOptIn(Boolean(prefill.buyerPhone));
    setProposeOpen(true);
  }, [prefill?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  async function onSubmitPropose() {
    setFormError(null);
    const amount = Number(creditAmount);
    if (!buyerEmail.trim() || !goodsDescription.trim() || !dueAt.trim() || !Number.isFinite(amount) || amount < 1000) {
      setFormError("Buyer email, goods description, due date and an amount of at least NGN 1,000 are required.");
      return;
    }
    try {
      await onPropose({
        buyerEmail: buyerEmail.trim(),
        goodsDescription: goodsDescription.trim(),
        creditAmount: amount,
        dueAt: dueAt.trim(),
        buyerPhone: buyerPhone.trim() || undefined,
        buyerWhatsappOptIn: buyerPhone.trim() ? whatsappOptIn : undefined,
      });
      setProposeOpen(false);
      setBuyerEmail("");
      setGoodsDescription("");
      setDueAt("");
      setBuyerPhone("");
      setWhatsappOptIn(false);
      setAgreementExecuted(true);
    } catch (caught) {
      setFormError(caught instanceof Error ? caught.message : "Failed to propose agreement.");
    }
  }

  const stats = agreements.reduce(
    (acc, a) => {
      const isSupplier = a.supplierId === currentUserId;
      if (isSupplier) acc.receivable += a.creditAmount;
      else acc.payable += a.creditAmount;
      acc.outstanding += a.outstanding;
      if (a.status === "ACTIVE" || a.status === "PROPOSED") acc.active += 1;
      return acc;
    },
    { receivable: 0, payable: 0, outstanding: 0, active: 0 }
  );

  const filtered = agreements.filter((a) => {
    const isSupplier = a.supplierId === currentUserId;
    if (filter === "all") return true;
    if (filter === "active") return a.status === "ACTIVE" || a.status === "PROPOSED";
    if (filter === "supplying") return isSupplier;
    if (filter === "buying") return !isSupplier;
    if (filter === "completed") return a.status === "COMPLETED";
    return true;
  });

  function statusPalette(status: string): { color: string; label: string } {
    if (status === "COMPLETED") return { color: theme.success, label: "Completed" };
    if (status === "ACTIVE") return { color: theme.primary, label: "Active" };
    if (status === "PROPOSED") return { color: theme.warning, label: "Proposed" };
    if (status === "DEFAULTED") return { color: theme.danger, label: "Defaulted" };
    return { color: theme.onSurfaceVariant, label: status };
  }

  return (
    <View>
      <View style={styles.lendingSummaryStrip}>
        <View style={[styles.lendingSummaryCard, styles.lendingSummaryFeature]}>
          <Text style={styles.lendingSummaryEyebrowLight}>OUTSTANDING</Text>
          <Text style={styles.lendingSummaryValueLight}>₦{stats.outstanding.toLocaleString()}</Text>
          <Text style={styles.lendingSummaryFootLight}>
            {stats.active} active agreement{stats.active === 1 ? "" : "s"}
          </Text>
        </View>
        <View style={styles.lendingSummaryRow}>
          <View style={styles.lendingSummaryCard}>
            <Text style={styles.lendingSummaryEyebrow}>RECEIVABLE</Text>
            <Text style={styles.lendingSummaryValue}>₦{stats.receivable.toLocaleString()}</Text>
          </View>
          <View style={styles.lendingSummaryCard}>
            <Text style={styles.lendingSummaryEyebrow}>PAYABLE</Text>
            <Text style={styles.lendingSummaryValue}>₦{stats.payable.toLocaleString()}</Text>
          </View>
        </View>
      </View>

      <View style={styles.tradeCreateMobileCard}>
        <Text style={styles.tradeCreateKicker}>New trade agreement</Text>
        <Text style={styles.tradeCreateTitle}>Create a formal buyer credit</Text>
        <Text style={styles.tradeCreateBody}>
          Record customer details, goods supplied, repayment date, and buyer acceptance under Assist NG trade-credit rules.
        </Text>

        <View style={styles.tradeSupplierBadge}>
          <Text style={styles.tradeSupplierBadgeKicker}>Issuing entity</Text>
          <Text style={styles.tradeSupplierBadgeTitle}>Assist NG verified supplier</Text>
          <Text style={styles.tradeSupplierBadgeBody}>Agreement history contributes to buyer Trust Score outcomes.</Text>
        </View>

        <Field
          keyboardType="email-address"
          label="Buyer email"
          onChangeText={setBuyerEmail}
          value={buyerEmail}
        />
        <Field label="Goods / invoice details" onChangeText={setGoodsDescription} value={goodsDescription} />
        <View style={styles.tradeCreateFieldRow}>
          <View style={{ flex: 1 }}>
            <Field
              keyboardType="phone-pad"
              label="Credit amount (NGN)"
              onChangeText={setCreditAmount}
              value={creditAmount}
            />
          </View>
          <View style={{ flex: 1 }}>
            <DateField label="Due date" mode="future" onChange={setDueAt} value={dueAt} />
          </View>
        </View>
        <Field
          keyboardType="phone-pad"
          label="Buyer phone (optional)"
          onChangeText={setBuyerPhone}
          value={buyerPhone}
        />
        <Pressable
          accessibilityRole="button"
          disabled={!buyerPhone.trim()}
          onPress={() => setWhatsappOptIn(!whatsappOptIn)}
          style={[
            styles.tradeToggleCard,
            whatsappOptIn && styles.tradeToggleCardActive,
            !buyerPhone.trim() && styles.buttonDisabled,
          ]}
        >
          <View>
            <Text style={styles.tradeToggleTitle}>WhatsApp invite</Text>
            <Text style={styles.tradeToggleBody}>Send the buyer an agreement notice</Text>
          </View>
          <Text style={styles.tradeToggleState}>{whatsappOptIn ? "On" : "Off"}</Text>
        </Pressable>
        <View style={styles.tradeRiskMobileCard}>
          <Text style={styles.tradeCreateKicker}>Risk projection</Text>
          <Text style={styles.tradeRiskMobileTitle}>Buyer acceptance required</Text>
          <Text style={styles.tradeCreateBody}>
            Repayment, default, and completion events will be written to the Trust Score ledger.
          </Text>
        </View>
        {formError ? (
          <View style={styles.alertBanner}>
            <View style={styles.alertBannerIcon}>
              <Text style={{ color: theme.warning, fontSize: 14, fontWeight: "800" }}>!</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.alertBannerTitle, { color: theme.onWarningContainer }]}>Check the form</Text>
              <Text style={[styles.alertBannerBody, { color: theme.onWarningContainer }]}>{formError}</Text>
            </View>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          disabled={isProposing}
          onPress={onSubmitPropose}
          style={[styles.primaryButton, isProposing && styles.buttonDisabled]}
        >
          {isProposing ? (
            <ActivityIndicator color={theme.onPrimary} />
          ) : (
            <Text style={styles.primaryButtonText}>Generate and send agreement</Text>
          )}
        </Pressable>
      </View>

      {agreementExecuted ? (
        <View style={styles.tradeSuccessMobileCard}>
          <View style={styles.tradeSuccessMobileMark}>
            <Text style={styles.tradeSuccessMobileMarkText}>✓</Text>
          </View>
          <Text style={styles.tradeCreateKicker}>Agreement executed</Text>
          <Text style={styles.tradeCreateTitle}>Trade agreement generated</Text>
          <Text style={styles.tradeCreateBody}>
            The agreement has been recorded and is awaiting buyer acceptance before activation.
          </Text>
          <View style={styles.tradeSuccessMobileGrid}>
            <View>
              <Text style={styles.tradeSuccessMobileLabel}>Status</Text>
              <Text style={styles.tradeSuccessMobileValue}>Proposed</Text>
            </View>
            <View>
              <Text style={styles.tradeSuccessMobileLabel}>Ledger reference</Text>
              <Text style={styles.tradeSuccessMobileValue}>Pending sync</Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => setAgreementExecuted(false)}
            style={styles.tradeSuccessMobileButton}
          >
            <Text style={styles.tradeSuccessMobileButtonText}>Return to trade credit</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.tradeInvoiceMobileCard}>
        <Text style={styles.tradeCreateKicker}>Review digital invoice</Text>
        <View style={styles.tradeInvoicePreviewMobile}>
          <View style={styles.tradeInvoicePaperMobile}>
            <Text style={styles.tradeInvoicePaperKicker}>Invoice</Text>
            <Text style={styles.tradeInvoicePaperTitle}>{goodsDescription || "Goods supplied on credit"}</Text>
            <Text style={styles.tradeInvoicePaperMeta}>NGN {Number(creditAmount || 0).toLocaleString()}</Text>
          </View>
        </View>
        <View style={styles.tradeInvoiceBreakdownMobile}>
          <Text style={styles.tradeSuccessMobileLabel}>Parsed invoice amount</Text>
          <Text style={styles.tradeInvoiceAmountMobile}>NGN {Number(creditAmount || 0).toLocaleString()}</Text>
          <Text style={styles.tradeCreateBody}>Buyer acceptance and repayment history will be logged to Trust Score.</Text>
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.lendingFilters}
        contentContainerStyle={styles.lendingFiltersContent}
      >
        {(
          [
            ["all", "All"],
            ["active", "Active"],
            ["supplying", "Supplying"],
            ["buying", "Buying"],
            ["completed", "Completed"],
          ] as const
        ).map(([key, label]) => {
          const active = filter === key;
          return (
            <Pressable
              accessibilityRole="button"
              key={key}
              onPress={() => setFilter(key)}
              style={[styles.lendingFilterPill, active && styles.lendingFilterPillActive]}
            >
              <Text style={[styles.lendingFilterPillText, active && styles.lendingFilterPillTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {filtered.length === 0 ? (
        <View style={styles.lendingEmpty}>
          <View style={styles.lendingEmptyIcon}>
            <Text style={styles.lendingEmptyIconText}>▤</Text>
          </View>
          <Text style={styles.lendingEmptyTitle}>
            {agreements.length === 0 ? "No trade credit yet" : "Nothing matches this filter"}
          </Text>
          <Text style={styles.lendingEmptyBody}>
            {agreements.length === 0
              ? "Issue trade credit to a buyer using the button below."
              : "Try another filter above."}
          </Text>
        </View>
      ) : (
        filtered.map((agreement) => {
          const isSupplier = agreement.supplierId === currentUserId;
          const palette = statusPalette(agreement.status);
          const dueDate = new Date(agreement.dueAt);
          const isOverdue = (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") && dueDate < new Date();
          const total = agreement.creditAmount;
          const paidPct =
            total > 0 ? Math.max(0, Math.min(100, Math.round(((total - agreement.outstanding) / total) * 100))) : 0;
          return (
            <View key={agreement.id} style={styles.lendingCard}>
              <View style={[styles.lendingCardStripe, { backgroundColor: palette.color }]} />
              <View style={styles.lendingCardBody}>
                <View style={styles.lendingCardHead}>
                  <View style={[styles.lendingCardRolePill, isSupplier ? styles.lendingRoleLender : styles.lendingRoleBorrower]}>
                    <Text
                      style={[
                        styles.lendingCardRoleText,
                        { color: isSupplier ? theme.primary : theme.onSurfaceVariant },
                      ]}
                    >
                      {isSupplier ? "SUPPLYING" : "BUYING"}
                    </Text>
                  </View>
                  <Text style={[styles.lendingCardStatus, { color: isOverdue ? theme.danger : palette.color }]}>
                    {isOverdue ? "OVERDUE" : palette.label.toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.lendingCardPrincipalLabel}>
                  {agreement.goodsDescription ? agreement.goodsDescription.toUpperCase() : "TRADE CREDIT"}
                </Text>
                <Text style={styles.lendingCardPrincipal}>₦{agreement.creditAmount.toLocaleString()}</Text>
                <View style={styles.lendingCardMeta}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lendingCardMetaLabel}>OUTSTANDING</Text>
                    <Text style={styles.lendingCardMetaValue}>₦{agreement.outstanding.toLocaleString()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lendingCardMetaLabel}>DUE</Text>
                    <Text style={styles.lendingCardMetaValue}>{dueDate.toLocaleDateString()}</Text>
                  </View>
                </View>
                <View style={styles.lendingCardProgressRow}>
                  <Text style={styles.lendingCardProgressLabel}>Repayment</Text>
                  <Text style={styles.lendingCardProgressLabel}>{paidPct}%</Text>
                </View>
                <View style={styles.lendingCardTrack}>
                  <View style={[styles.lendingCardFill, { width: `${paidPct}%`, backgroundColor: palette.color }]} />
                </View>
              </View>
            </View>
          );
        })
      )}

      {proposeOpen && (
        <View style={[styles.card, { marginTop: 16 }]}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardKicker}>Issue trade credit</Text>
              <Text style={styles.cardTitle}>New agreement</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setProposeOpen(false)}
              style={styles.walletActionClose}
            >
              <Text style={styles.walletActionCloseText}>✕</Text>
            </Pressable>
          </View>
          <Field
            keyboardType="email-address"
            label="Buyer email"
            onChangeText={setBuyerEmail}
            value={buyerEmail}
          />
          <Field label="Goods / services description" onChangeText={setGoodsDescription} value={goodsDescription} />
          <Field
            keyboardType="phone-pad"
            label="Credit amount (NGN)"
            onChangeText={setCreditAmount}
            value={creditAmount}
          />
          <DateField label="Due date" mode="future" onChange={setDueAt} value={dueAt} />
          <Field
            keyboardType="phone-pad"
            label="Buyer phone (optional)"
            onChangeText={setBuyerPhone}
            value={buyerPhone}
          />
          <Pressable
            accessibilityRole="button"
            disabled={!buyerPhone.trim()}
            onPress={() => setWhatsappOptIn(!whatsappOptIn)}
            style={[
              styles.preferenceButton,
              whatsappOptIn && styles.preferenceButtonActive,
              !buyerPhone.trim() && styles.buttonDisabled,
            ]}
          >
            <Text style={[styles.preferenceButtonText, whatsappOptIn && styles.preferenceButtonTextActive]}>
              {whatsappOptIn ? "WhatsApp invite will be sent" : "Send WhatsApp invite"}
            </Text>
            <Text style={styles.groupMeta}>Only if this number is on WhatsApp</Text>
          </Pressable>
          {formError ? (
            <View style={styles.alertBanner}>
              <View style={styles.alertBannerIcon}>
                <Text style={{ color: theme.warning, fontSize: 14, fontWeight: "800" }}>⚠</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.alertBannerTitle, { color: theme.onWarningContainer }]}>Check the form</Text>
                <Text style={[styles.alertBannerBody, { color: theme.onWarningContainer }]}>{formError}</Text>
              </View>
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            disabled={isProposing}
            onPress={onSubmitPropose}
            style={[styles.primaryButton, isProposing && styles.buttonDisabled]}
          >
            {isProposing ? (
              <ActivityIndicator color={theme.onPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>Propose agreement</Text>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

function WalletScreen({
  balance,
  hasWallet,
  transactions,
  depositAmount,
  withdrawAmount,
  setDepositAmount,
  setWithdrawAmount,
  onCreateWallet,
  onDeposit,
  onWithdraw,
  isCreating,
  isDepositing,
  isWithdrawing,
}: {
  balance: number;
  hasWallet: boolean;
  transactions: WalletTransactionsListResponse["transactions"];
  depositAmount: string;
  withdrawAmount: string;
  setDepositAmount: (value: string) => void;
  setWithdrawAmount: (value: string) => void;
  onCreateWallet: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  isCreating: boolean;
  isDepositing: boolean;
  isWithdrawing: boolean;
}) {
  const [action, setAction] = useState<"deposit" | "withdraw" | null>(null);

  const summary = transactions.reduce(
    (acc, tx) => {
      if (tx.type === "CREDIT") acc.credits += tx.amount;
      else acc.debits += tx.amount;
      return acc;
    },
    { credits: 0, debits: 0 }
  );

  if (!hasWallet) {
    return (
      <View>
        <View style={styles.walletHeroEmpty}>
          <Text style={styles.walletHeroEmptyEyebrow}>WALLET</Text>
          <Text style={styles.walletHeroEmptyTitle}>Create your ASSIST wallet</Text>
          <Text style={styles.walletHeroEmptyBody}>
            Your wallet powers contributions, lending repayments, and payouts. Setup takes a minute.
          </Text>
          <Pressable
            accessibilityRole="button"
            disabled={isCreating}
            onPress={onCreateWallet}
            style={[styles.primaryButton, { alignSelf: "flex-start", marginTop: 8 }]}
          >
            {isCreating ? (
              <ActivityIndicator color={theme.onPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>Create wallet</Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View>
      {/* Gradient hero */}
      <View style={styles.walletScreenHero}>
        <Text style={styles.walletScreenEyebrow}>AVAILABLE BALANCE</Text>
        <Text style={styles.walletScreenAmount}>₦{balance.toLocaleString()}</Text>

        <View style={styles.walletScreenStats}>
          <View>
            <Text style={styles.walletScreenStatsLabel}>TOTAL IN</Text>
            <Text style={styles.walletScreenStatsValue}>₦{summary.credits.toLocaleString()}</Text>
          </View>
          <View style={styles.walletScreenStatsDivider} />
          <View>
            <Text style={styles.walletScreenStatsLabel}>TOTAL OUT</Text>
            <Text style={styles.walletScreenStatsValue}>₦{summary.debits.toLocaleString()}</Text>
          </View>
        </View>

        <View style={styles.walletScreenActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setAction(action === "deposit" ? null : "deposit")}
            style={[
              styles.walletScreenActionPrimary,
              action === "deposit" && styles.walletScreenActionActive,
            ]}
          >
            <View style={styles.walletScreenActionIconPrimary}>
              <Text style={{ color: theme.primary, fontWeight: "800" }}>↓</Text>
            </View>
            <Text style={styles.walletScreenActionPrimaryText}>Fund wallet</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => setAction(action === "withdraw" ? null : "withdraw")}
            style={[
              styles.walletScreenActionGhost,
              action === "withdraw" && styles.walletScreenActionActive,
            ]}
          >
            <View style={styles.walletScreenActionIconGhost}>
              <Text style={{ color: theme.onPrimary, fontWeight: "800" }}>↑</Text>
            </View>
            <Text style={styles.walletScreenActionGhostText}>Withdraw</Text>
          </Pressable>
        </View>
      </View>

      {/* Inline action panel */}
      {action ? (
        <View style={styles.walletActionPanel}>
          <View style={styles.groupsCreateOpenHead}>
            <Text style={styles.mobileIntroTitle}>
              {action === "deposit" ? "Fund your wallet" : "Withdraw to your bank"}
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setAction(null)}
              style={styles.walletActionClose}
            >
              <Text style={styles.walletActionCloseText}>✕</Text>
            </Pressable>
          </View>
          <Text style={styles.walletActionHint}>
            {action === "deposit"
              ? "Funds will reflect immediately in your wallet."
              : "Withdrawals settle to the bank account linked to your ASSIST wallet."}
          </Text>
          <Text style={styles.walletAmountLabel}>AMOUNT</Text>
          <View style={styles.walletAmountInput}>
            <Text style={styles.walletAmountCurrency}>₦</Text>
            <TextInput
              keyboardType="numeric"
              onChangeText={action === "deposit" ? setDepositAmount : setWithdrawAmount}
              style={styles.walletAmountField}
              value={action === "deposit" ? depositAmount : withdrawAmount}
            />
          </View>
          <View style={styles.walletQuickAmounts}>
            {[1000, 5000, 10000, 20000].map((amount) => (
              <Pressable
                accessibilityRole="button"
                key={amount}
                onPress={() => {
                  if (action === "deposit") setDepositAmount(String(amount));
                  else setWithdrawAmount(String(amount));
                }}
                style={styles.walletQuickAmountPill}
              >
                <Text style={styles.walletQuickAmountText}>₦{amount.toLocaleString()}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={
              (action === "deposit" && isDepositing) ||
              (action === "withdraw" && (isWithdrawing || balance < Number(withdrawAmount || 0)))
            }
            onPress={action === "deposit" ? onDeposit : onWithdraw}
            style={[styles.primaryButton, { marginTop: 12 }]}
          >
            {(action === "deposit" && isDepositing) || (action === "withdraw" && isWithdrawing) ? (
              <ActivityIndicator color={theme.onPrimary} />
            ) : (
              <Text style={styles.primaryButtonText}>
                {action === "deposit" ? "Confirm deposit" : "Confirm withdrawal"}
              </Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {/* Transaction history */}
      <Text style={styles.walletHistoryHeading}>Transaction history</Text>
      {transactions.length === 0 ? (
        <View style={styles.lendingEmpty}>
          <View style={styles.lendingEmptyIcon}>
            <Text style={styles.lendingEmptyIconText}>▤</Text>
          </View>
          <Text style={styles.lendingEmptyTitle}>No transactions yet</Text>
          <Text style={styles.lendingEmptyBody}>
            Once you fund or use your wallet, the ledger will populate here.
          </Text>
        </View>
      ) : (
        transactions.map((tx) => {
          const label = describeTransaction(tx);
          const tone: CatTone = label.startsWith("Deposit")
            ? "deposit"
            : label.startsWith("Withdrawal")
            ? "withdrawal"
            : label.includes("Payout")
            ? "payout"
            : label.includes("Recovery")
            ? "recovery"
            : label.includes("P2P") || label.includes("Lending")
            ? "lending"
            : label.includes("Trade")
            ? "trade"
            : "neutral";
          const badge = catBadgeStyle(tone);
          const glyph = label.startsWith("Deposit")
            ? "↓"
            : label.startsWith("Withdrawal")
            ? "↑"
            : label.includes("Payout")
            ? "★"
            : label.includes("Recovery")
            ? "↻"
            : label.includes("P2P") || label.includes("Lending")
            ? "↔"
            : label.includes("Trade")
            ? "▤"
            : "•";
          const isCredit = tx.type === "CREDIT";
          return (
            <View key={tx.id} style={styles.walletHistoryRow}>
              <View style={[styles.catBadge, { backgroundColor: badge.backgroundColor, width: 40, height: 40 }]}>
                <Text style={{ color: badge.color, fontSize: 16, fontWeight: "800" }}>{glyph}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.walletHistoryTitle}>{label}</Text>
                <Text style={styles.walletHistoryMeta}>
                  {new Date(tx.createdAt).toLocaleString()} · {tx.status}
                </Text>
              </View>
              <Text style={[styles.walletHistoryAmount, isCredit && styles.walletHistoryAmountCredit]}>
                {isCredit ? "+" : "−"}₦{tx.amount.toLocaleString()}
              </Text>
            </View>
          );
        })
      )}
    </View>
  );
}

const TRUST_EXPLAINER_SECTIONS: { id: string; title: string; body: string }[] = [
  {
    id: "what",
    title: "What is the Assist Trust Score?",
    body: "Your ATS is a 0–100 number that reflects how reliably you participate in financial commitments on ASSIST — repaying loans on time, contributing to groups, completing identity checks, and earning the trust of people you transact with. It is a portable reputation you build yourself.",
  },
  {
    id: "how",
    title: "How is it calculated?",
    body: "Identity Trust (up to 20) from verification tiers. Contribution Reliability (up to 35) from on-time payments and repayments. Community Trust (up to 15) from vouching and visible track record. Plus a confidence rating that reflects how much activity we have observed.",
  },
  {
    id: "increase",
    title: "How do I increase my score?",
    body: "Complete the next verification level. Pay contributions on time, every cycle. Repay personal lending agreements early or on time. Stay in your groups and cooperatives long term. Accept verification or vouching requests from people who know you.",
  },
  {
    id: "deduct",
    title: "What causes deductions?",
    body: "Missing contributions past the grace period. Defaulting on a lending agreement. Repeated late payments. Removal from a group or cooperative after governance vote. Confirmed fraud or harassment reports against you.",
  },
];

function TrustExplainerAccordion() {
  const [openId, setOpenId] = useState<string | null>("what");
  return (
    <View style={styles.trustExplainer}>
      <Text style={styles.trustExplainerHeading}>Understanding your Trust Score</Text>
      {TRUST_EXPLAINER_SECTIONS.map((section) => {
        const isOpen = openId === section.id;
        return (
          <View key={section.id} style={[styles.trustExplainerItem, isOpen && styles.trustExplainerItemOpen]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setOpenId(isOpen ? null : section.id)}
              style={styles.trustExplainerTrigger}
            >
              <Text style={styles.trustExplainerTitle}>{section.title}</Text>
              <Text style={styles.trustExplainerChevron}>{isOpen ? "−" : "+"}</Text>
            </Pressable>
            {isOpen ? <Text style={styles.trustExplainerBody}>{section.body}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

function DashboardSummaryCard({
  assistScore,
  groups,
  identityVerified,
  notifications,
  onNavigate,
  user
}: {
  assistScore: AssistScoreResponse | null;
  groups: PublicGroup[];
  identityVerified: boolean;
  notifications: NotificationsListResponse;
  onNavigate: (tab: MobileTab) => void;
  user: LoginResponse["user"];
}) {
  const activeGroups = groups.filter((group) => group.status === "ACTIVE");
  const pendingCount = notifications.unreadCount + (identityVerified ? 0 : 1);

  return (
    <View style={styles.dashboardSummaryCard}>
      <View style={styles.dashboardSummaryHeader}>
        <View>
          <Text style={styles.dashboardSummaryEyebrow}>Wallet dashboard</Text>
          <Text style={styles.dashboardSummaryTitle}>Welcome back, {user.firstName}</Text>
          <Text style={styles.dashboardSummaryBody}>
            Your trust tier is {verificationTierCopy[user.verificationLevel]?.label ?? "Foundation"}. Keep groups funded and obligations clear.
          </Text>
        </View>
        <View style={styles.dashboardScorePill}>
          <Text style={styles.dashboardScoreLabel}>ATS</Text>
          <Text style={styles.dashboardScoreValue}>{assistScore?.score.score ?? "--"}</Text>
        </View>
      </View>
      <View style={styles.dashboardActionGrid}>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("trust")} style={styles.dashboardActionPrimary}>
          <Text style={styles.dashboardActionPrimaryText}>Trust</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("groups")} style={styles.dashboardAction}>
          <Text style={styles.dashboardActionText}>Groups</Text>
          <Text style={styles.dashboardActionValue}>{groups.length}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("profile")} style={styles.dashboardAction}>
          <Text style={styles.dashboardActionText}>Verify</Text>
          <Text style={styles.dashboardActionValue}>{identityVerified ? "Done" : "Open"}</Text>
        </Pressable>
      </View>
      <View style={styles.dashboardSplit}>
        <View style={styles.dashboardMiniPanel}>
          <Text style={styles.cardKicker}>My Active Groups</Text>
          <Text style={styles.dashboardPanelValue}>{activeGroups.length}</Text>
          <Text style={styles.emptyText}>
            {activeGroups[0]?.name ?? "No active groups yet"}
          </Text>
        </View>
        <View style={styles.dashboardMiniPanel}>
          <Text style={styles.cardKicker}>Pending Obligations</Text>
          <Text style={styles.dashboardPanelValue}>{pendingCount}</Text>
          <Text style={styles.emptyText}>
            {pendingCount ? "Review notifications or verification" : "All clear"}
          </Text>
        </View>
      </View>
    </View>
  );
}

function BusinessDashboardCard({
  assistScore,
  onNavigate,
  user
}: {
  assistScore: AssistScoreResponse | null;
  onNavigate: (tab: MobileTab) => void;
  user: LoginResponse["user"];
}) {
  const score = assistScore?.score.score ?? 75;

  return (
    <View style={styles.businessDashboard}>
      <View style={styles.businessAlert}>
        <Text style={styles.businessAlertIcon}>!</Text>
        <View style={styles.businessAlertCopy}>
          <Text style={styles.businessAlertTitle}>Action Required: {user.firstName} Solutions</Text>
          <Text style={styles.businessAlertBody}>Verification pending. Complete KYC to increase your trade limits.</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("trust")} style={styles.businessAlertButton}>
          <Text style={styles.businessAlertButtonText}>Verify</Text>
        </Pressable>
      </View>

      <View style={styles.businessMetricCard}>
        <Text style={styles.cardKicker}>Total receivables</Text>
        <View style={styles.businessMetricRow}>
          <Text style={styles.businessMetricValue}>NGN 12.8M</Text>
          <Text style={styles.businessGain}>+12% vs LY</Text>
        </View>
        <View style={styles.businessBars}>
          {[38, 52, 74, 58, 86].map((height, index) => (
            <View key={index} style={[styles.businessBar, { height }]} />
          ))}
        </View>
      </View>

      <View style={styles.businessMetricGrid}>
        <View style={styles.businessMetricSmall}>
          <Text style={styles.cardKicker}>Active agreements</Text>
          <Text style={styles.businessMetricValue}>42</Text>
          <Text style={styles.businessChip}>8 expiring soon</Text>
        </View>
        <View style={styles.businessMetricSmall}>
          <Text style={styles.cardKicker}>Monthly credit volume</Text>
          <Text style={styles.businessMetricValue}>NGN 4.2M</Text>
          <Text style={styles.businessChip}>Tier {score >= 75 ? 2 : 1}</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.dashboardActionGrid}>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("wallet")} style={styles.dashboardActionPrimary}>
          <Text style={styles.dashboardActionPrimaryText}>Send Invoice</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("groups")} style={styles.dashboardAction}>
          <Text style={styles.dashboardActionText}>New Trade Agreement</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" onPress={() => onNavigate("trust")} style={styles.businessSearchButton}>
        <Text style={styles.businessSearchButtonText}>Customer Trust Search</Text>
      </Pressable>

      <RecentBusinessTransactions />

      <View style={styles.growthToolkit}>
        <Text style={styles.growthTitle}>Institutional Growth Toolset</Text>
        <Text style={styles.growthBody}>
          Leverage transaction history to build a trust score that unlocks lower interest trade agreements and credit lines.
        </Text>
        <View style={styles.growthLevelCard}>
          <Text style={styles.cardKicker}>Your level</Text>
          <Text style={styles.businessChip}>Tier 2</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.max(10, Math.min(100, score))}%` }]} />
          </View>
          <Text style={styles.emptyText}>{score}/100 pts to Tier 3</Text>
        </View>
      </View>
    </View>
  );
}

function CooperativeDashboardCard({
  groups,
  onNavigate,
  user
}: {
  groups: PublicGroup[];
  onNavigate: (tab: MobileTab) => void;
  user: LoginResponse["user"];
}) {
  const activeGroups = groups.filter((group) => group.status === "ACTIVE");

  return (
    <View style={styles.businessDashboard}>
      <View style={styles.dashboardSummaryCard}>
        <Text style={styles.dashboardSummaryEyebrow}>Cooperative dashboard</Text>
        <Text style={styles.dashboardSummaryTitle}>Welcome, {user.firstName}</Text>
        <Text style={styles.dashboardSummaryBody}>
          Manage member circles, pooled contributions, governance votes, and transparent payout readiness.
        </Text>
      </View>
      <View style={styles.businessMetricGrid}>
        <View style={styles.businessMetricSmall}>
          <Text style={styles.cardKicker}>Active circles</Text>
          <Text style={styles.businessMetricValue}>{activeGroups.length}</Text>
          <Text style={styles.businessChip}>Community live</Text>
        </View>
        <View style={styles.businessMetricSmall}>
          <Text style={styles.cardKicker}>Members managed</Text>
          <Text style={styles.businessMetricValue}>{groups.reduce((sum, group) => sum + group.memberCount, 0)}</Text>
          <Text style={styles.businessChip}>Transparent ledger</Text>
        </View>
      </View>
      <Pressable accessibilityRole="button" onPress={() => onNavigate("groups")} style={styles.dashboardActionPrimary}>
        <Text style={styles.dashboardActionPrimaryText}>Open Cooperative Workspace</Text>
      </Pressable>
    </View>
  );
}


function RecentBusinessTransactions() {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.sectionTitle}>Recent Transactions</Text>
        <Text style={styles.textButton}>View all</Text>
      </View>
      {[
        ["Invoice #8821 to Aliko Wholesales", "NGN 245,000", "Pending"],
        ["Invoice #8820 to Gbagada Logistics", "NGN 1,120,000", "Paid"],
        ["Invoice #8819 to Maryam & Sons", "NGN 45,000", "Paid"]
      ].map(([title, amount, status]) => (
        <View key={title} style={styles.transactionRow}>
          <View style={styles.transactionIcon}>
            <Text style={styles.transactionIconText}>#</Text>
          </View>
          <View style={styles.transactionDetails}>
            <Text style={styles.transactionTitle}>{title}</Text>
            <Text style={styles.transactionMeta}>Sent via WhatsApp</Text>
          </View>
          <View style={styles.transactionAmountColumn}>
            <Text style={styles.transactionAmountDebit}>{amount}</Text>
            <Text style={styles.businessChip}>{status}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

function OnboardingCard({
  address,
  bvn,
  city,
  dateOfBirth,
  disabled,
  identity,
  depositAmount,
  isCreatingWallet,
  isDepositing,
  isWithdrawing,
  isVerifyingIdentity,
  lga,
  nin,
  onCreateWallet,
  onDeposit,
  onWithdraw,
  onVerifyIdentity,
  selfieReference,
  setAddress,
  setBvn,
  setCity,
  setDateOfBirth,
  setDepositAmount,
  setWithdrawAmount,
  setLga,
  setNin,
  setSelfieReference,
  setStateName,
  stateName,
  verificationStatus,
  wallet,
  walletTransactions,
  withdrawAmount
}: {
  address: string;
  bvn: string;
  city: string;
  dateOfBirth: string;
  depositAmount: string;
  disabled: boolean;
  identity: IdentityVerificationResponse | null;
  isCreatingWallet: boolean;
  isDepositing: boolean;
  isWithdrawing: boolean;
  isVerifyingIdentity: boolean;
  lga: string;
  nin: string;
  onCreateWallet: () => void;
  onDeposit: () => void;
  onWithdraw: () => void;
  onVerifyIdentity: () => void;
  selfieReference: string;
  setAddress: (value: string) => void;
  setBvn: (value: string) => void;
  setCity: (value: string) => void;
  setDateOfBirth: (value: string) => void;
  setDepositAmount: (value: string) => void;
  setWithdrawAmount: (value: string) => void;
  setLga: (value: string) => void;
  setNin: (value: string) => void;
  setSelfieReference: (value: string) => void;
  setStateName: (value: string) => void;
  stateName: string;
  verificationStatus: VerificationStatusResponse | null;
  wallet: WalletResponse | null;
  walletTransactions: WalletTransactionsListResponse;
  withdrawAmount: string;
}) {
  const activeWallet = wallet?.wallet ?? null;
  const identityVerified = Boolean(identity?.verification.identityVerified || verificationStatus?.verification?.identityVerified);

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Onboarding</Text>
          <Text style={styles.cardTitle}>{identityVerified ? "Verified member" : activeWallet ? "Verify identity" : "Create wallet"}</Text>
        </View>
      </View>

      <StatusRow label="Wallet" value={activeWallet ? `${activeWallet.status} / ${activeWallet.currency}` : wallet?.nextStep ?? "CREATE_WALLET"} />
      <StatusRow label="Identity" value={identityVerified ? "Verified" : "Pending"} />
      <StatusRow label="Sensitive data stored" value="No NIN / No BVN" />

      {!activeWallet ? (
        <>
          <View style={styles.formGrid}>
            <DateField label="Date of birth" mode="past" onChange={setDateOfBirth} value={dateOfBirth} />
            <Field label="State" onChangeText={setStateName} value={stateName} />
          </View>
          <View style={styles.formGrid}>
            <Field label="LGA" onChangeText={setLga} value={lga} />
            <Field label="City" onChangeText={setCity} value={city} />
          </View>
          <Field label="Address" onChangeText={setAddress} value={address} />
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onCreateWallet}
            style={[styles.primaryButton, disabled && styles.buttonDisabled]}
          >
            {isCreatingWallet ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Create wallet</Text>
            )}
          </Pressable>
        </>
      ) : null}

      {activeWallet ? (
        <View style={styles.formGrid}>
          <Field keyboardType="phone-pad" label="Deposit amount (NGN)" onChangeText={setDepositAmount} value={depositAmount} />
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onDeposit}
            style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
          >
            {isDepositing ? (
              <ActivityIndicator color={theme.secondary} />
            ) : (
              <Text style={styles.secondaryButtonText}>Deposit</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {activeWallet ? (
        <View style={styles.formGrid}>
          <Field keyboardType="phone-pad" label="Withdraw amount (NGN)" onChangeText={setWithdrawAmount} value={withdrawAmount} />
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onWithdraw}
            style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
          >
            {isWithdrawing ? (
              <ActivityIndicator color={theme.secondary} />
            ) : (
              <Text style={styles.secondaryButtonText}>Withdraw</Text>
            )}
          </Pressable>
        </View>
      ) : null}

      {activeWallet && walletTransactions.transactions.length ? (
        <View style={styles.transactionList}>
          <Text style={styles.cardKicker}>Recent transactions</Text>
          {walletTransactions.transactions.slice(0, 5).map((transaction) => {
            const label = describeTransaction(transaction);
            const tone: CatTone = label.startsWith("Deposit")
              ? "deposit"
              : label.startsWith("Withdrawal")
              ? "withdrawal"
              : label.includes("Payout")
              ? "payout"
              : label.includes("Recovery")
              ? "recovery"
              : label.includes("P2P") || label.includes("Lending")
              ? "lending"
              : label.includes("Trade")
              ? "trade"
              : "neutral";
            const badge = catBadgeStyle(tone);
            const glyph = label.startsWith("Deposit")
              ? "↓"
              : label.startsWith("Withdrawal")
              ? "↑"
              : label.includes("Payout")
              ? "★"
              : label.includes("Recovery")
              ? "↻"
              : label.includes("P2P") || label.includes("Lending")
              ? "↔"
              : label.includes("Trade")
              ? "▤"
              : "•";
            return (
              <View key={transaction.id} style={styles.transactionRow}>
                <View style={[styles.catBadge, { backgroundColor: badge.backgroundColor }]}>
                  <Text style={{ color: badge.color, fontSize: 15, fontWeight: "800" }}>{glyph}</Text>
                </View>
                <View style={styles.transactionDetails}>
                  <Text style={styles.transactionTitle}>{label}</Text>
                  <Text style={styles.transactionMeta}>{new Date(transaction.createdAt).toLocaleString()}</Text>
                </View>
                <View style={styles.transactionAmountColumn}>
                  <Text style={transaction.type === "CREDIT" ? styles.transactionAmountCredit : styles.transactionAmountDebit}>
                    {transaction.type === "CREDIT" ? "+" : "-"}NGN {transaction.amount.toLocaleString()}
                  </Text>
                  <View style={[styles.statusPill, statusPillStyle(transaction.status)]}>
                    <Text style={[styles.statusPillText, statusPillTextStyle(transaction.status)]}>{transaction.status}</Text>
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ) : null}

      {activeWallet && !identityVerified ? (
        <>
          <View style={styles.formGrid}>
            <Field keyboardType="phone-pad" label="NIN" onChangeText={setNin} value={nin} />
            <Field keyboardType="phone-pad" label="BVN" onChangeText={setBvn} value={bvn} />
          </View>
          <Field label="Selfie reference" onChangeText={setSelfieReference} value={selfieReference} />
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onVerifyIdentity}
            style={[styles.primaryButton, disabled && styles.buttonDisabled]}
          >
            {isVerifyingIdentity ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Run identity check</Text>
            )}
          </Pressable>
        </>
      ) : null}
    </View>
  );
}

function GroupsCard({
  disabled,
  groups,
  isSubmitting,
  joinAdminFeeMode,
  joinMessage,
  onConsent,
  onJoin,
  onRefresh,
  onRequestJoin,
  onSelect,
  selectedGroup,
  selectedGroupDetail,
  setJoinAdminFeeMode,
  setJoinMessage
}: {
  disabled: boolean;
  groups: PublicGroup[];
  isSubmitting: boolean;
  joinAdminFeeMode: AdminFeeMode;
  joinMessage: string;
  onConsent: () => void;
  onJoin: () => void;
  onRefresh: () => void;
  onRequestJoin: () => void;
  onSelect: (group: PublicGroup) => void;
  selectedGroup: PublicGroup | null;
  selectedGroupDetail: GroupDetailResponse | null;
  setJoinAdminFeeMode: (value: AdminFeeMode) => void;
  setJoinMessage: (value: string) => void;
}) {
  const pendingRequest = selectedGroupDetail?.joinRequests.find((request) => request.status === "PENDING") ?? null;
  const [search, setSearch] = useState("");
  const [frequencyFilter, setFrequencyFilter] = useState<"ALL" | PublicGroup["contributionFrequency"]>("ALL");
  const [tierFilter, setTierFilter] = useState<"ALL" | PublicGroup["trustTier"]>("ALL");
  const filteredGroups = groups.filter((group) => {
    const matchesSearch =
      !search.trim() ||
      group.name.toLowerCase().includes(search.trim().toLowerCase()) ||
      group.trustTier.toLowerCase().includes(search.trim().toLowerCase());
    const matchesFrequency = frequencyFilter === "ALL" || group.contributionFrequency === frequencyFilter;
    const matchesTier = tierFilter === "ALL" || group.trustTier === tierFilter;
    return matchesSearch && matchesFrequency && matchesTier;
  });

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Groups</Text>
          <Text style={styles.cardTitle}>
            {selectedGroup ? selectedGroup.name : "No group yet"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={onRefresh}
          style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
        >
          <Text style={styles.secondaryButtonText}>Refresh</Text>
        </Pressable>
      </View>

      <View style={styles.groupSearchField}>
        <Text style={styles.groupSearchIcon}>⌕</Text>
        <TextInput
          onChangeText={setSearch}
          placeholder="Search groups by name or trust tier"
          placeholderTextColor={theme.onSurfaceVariant}
          style={styles.groupSearchInput}
          value={search}
        />
      </View>

      <Text style={styles.groupFilterLabel}>FREQUENCY</Text>
      <ScrollView
        contentContainerStyle={styles.groupFilterTrayContent}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.groupFilterTray}
      >
        {[
          { label: "All", value: "ALL" },
          { label: "Daily", value: "DAILY" },
          { label: "Weekly", value: "WEEKLY" },
          { label: "Monthly", value: "MONTHLY" }
        ].map((filter) => {
          const active = frequencyFilter === filter.value;
          return (
            <Pressable
              accessibilityRole="button"
              key={filter.value}
              onPress={() => setFrequencyFilter(filter.value as typeof frequencyFilter)}
              style={[styles.groupSegPill, active && styles.groupSegPillActive]}
            >
              <Text style={[styles.groupSegPillText, active && styles.groupSegPillTextActive]}>{filter.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <Text style={styles.groupFilterLabel}>TRUST TIER</Text>
      <ScrollView
        contentContainerStyle={styles.groupFilterTrayContent}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.groupFilterTray}
      >
        {[
          { label: "All Tiers", value: "ALL" },
          { label: "Standard", value: "STANDARD" },
          { label: "Enhanced", value: "ENHANCED" },
          { label: "Premium", value: "PREMIUM_TRUST" }
        ].map((filter) => {
          const active = tierFilter === filter.value;
          return (
            <Pressable
              accessibilityRole="button"
              key={filter.value}
              onPress={() => setTierFilter(filter.value as typeof tierFilter)}
              style={[styles.groupSegPill, active && styles.groupSegPillActive]}
            >
              <Text style={[styles.groupSegPillText, active && styles.groupSegPillTextActive]}>{filter.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {filteredGroups.length ? (
        <View style={styles.groupList}>
          {filteredGroups.map((group) => (
            <Pressable
              accessibilityRole="button"
              key={group.id}
              onPress={() => onSelect(group)}
              style={[
                styles.groupMarketCard,
                selectedGroup?.id === group.id && styles.groupButtonActive
              ]}
            >
              <View style={[styles.groupMarketAccent, group.trustTier === "PREMIUM_TRUST" ? styles.groupMarketAccentGold : group.trustTier === "ENHANCED" ? styles.groupMarketAccentGreen : null]} />
              <View style={styles.groupMarketHeader}>
                <View style={styles.groupText}>
                  <Text style={styles.groupPoolLabel}>{groupTrustPoolLabel(group.trustTier)}</Text>
                  <Text style={styles.groupName}>{group.name}</Text>
                </View>
                <View style={styles.groupMarketIcon}>
                  <Text style={styles.groupMarketIconText}>G</Text>
                </View>
              </View>
              <View style={styles.groupMarketStat}>
                <Text style={styles.groupMeta}>Contribution</Text>
                <Text style={styles.groupAmount}>
                  NGN {group.contributionAmount.toLocaleString()} / {frequencySuffix(group.contributionFrequency)}
                </Text>
              </View>
              <View style={styles.groupMarketStat}>
                <Text style={styles.groupMeta}>Slots Remaining</Text>
                <Text style={styles.groupAmount}>{Math.max(0, group.memberCap - group.memberCount)} of {group.memberCap}</Text>
              </View>
              <View style={styles.groupRequirementBadge}>
                <Text style={styles.groupRequirementText}>{groupTrustRequirementLabel(group.trustTier)}</Text>
              </View>
              <Text style={styles.groupMarketAction}>View Details</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyText}>No groups match this search and filter.</Text>
      )}

      {selectedGroupDetail ? (
        <View style={styles.groupDetailPanel}>
          <Text style={styles.cardKicker}>Join requirements</Text>
          <View style={styles.groupReqChipRow}>
            {(
              [
                ["Wallet", selectedGroupDetail.requirements.walletRequired],
                ["Identity", selectedGroupDetail.requirements.identityVerificationRequired],
                ["Consent", !selectedGroupDetail.currentUser.hasConsented],
              ] as const
            ).map(([label, required]) => (
              <View key={label} style={[styles.groupReqChip, required ? styles.groupReqChipRequired : styles.groupReqChipDone]}>
                <Text style={[styles.groupReqChipText, { color: required ? theme.onWarningContainer : theme.onSuccessContainer }]}>
                  {required ? "○" : "✓"} {label}
                </Text>
              </View>
            ))}
            {selectedGroupDetail.group.adminFeeEnabled ? (
              <View style={[styles.groupReqChip, styles.groupReqChipRequired]}>
                <Text style={[styles.groupReqChipText, { color: theme.onWarningContainer }]}>
                  ₦{selectedGroupDetail.group.adminFeeAmount.toLocaleString()} admin fee
                </Text>
              </View>
            ) : null}
            {selectedGroupDetail.currentUser.isMember ? (
              <View style={[styles.groupReqChip, styles.groupReqChipDone]}>
                <Text style={[styles.groupReqChipText, { color: theme.onSuccessContainer }]}>✓ Member</Text>
              </View>
            ) : null}
            {pendingRequest ? (
              <View style={[styles.groupReqChip, styles.groupReqChipRequired]}>
                <Text style={[styles.groupReqChipText, { color: theme.onWarningContainer }]}>
                  Request pending · {new Date(pendingRequest.createdAt).toLocaleDateString()}
                </Text>
              </View>
            ) : null}
          </View>

          <Text style={[styles.cardKicker, { marginTop: 8 }]}>Cycle summary</Text>
          <View style={styles.groupDetailMetaGrid}>
            <View style={styles.groupDetailMetaCell}>
              <Text style={styles.lendingCardMetaLabel}>CYCLES PAID</Text>
              <Text style={styles.lendingCardMetaValue}>
                {selectedGroupDetail.cycleSummary.paidCycles}/{selectedGroupDetail.cycleSummary.totalCycles}
              </Text>
            </View>
            <View style={styles.groupDetailMetaCell}>
              <Text style={styles.lendingCardMetaLabel}>NEXT</Text>
              <Text style={styles.lendingCardMetaValue}>
                {selectedGroupDetail.cycleSummary.nextAction === "GROUP_COMPLETED"
                  ? "Completed"
                  : selectedGroupDetail.cycleSummary.activeCycleNumber
                    ? `Cycle ${selectedGroupDetail.cycleSummary.activeCycleNumber} · ${selectedGroupDetail.cycleSummary.activeCycleState}`
                    : selectedGroupDetail.cycleSummary.nextAction}
              </Text>
            </View>
            <View style={styles.groupDetailMetaCell}>
              <Text style={styles.lendingCardMetaLabel}>COLLECTED</Text>
              <Text style={styles.lendingCardMetaValue}>₦{selectedGroupDetail.cycleSummary.totalCollected.toLocaleString()}</Text>
            </View>
            <View style={styles.groupDetailMetaCell}>
              <Text style={styles.lendingCardMetaLabel}>PAID OUT</Text>
              <Text style={styles.lendingCardMetaValue}>₦{selectedGroupDetail.cycleSummary.totalPaidOut.toLocaleString()}</Text>
            </View>
            {selectedGroupDetail.cycleSummary.lastPayoutCompletedAt ? (
              <View style={styles.groupDetailMetaCell}>
                <Text style={styles.lendingCardMetaLabel}>LAST PAYOUT</Text>
                <Text style={styles.lendingCardMetaValue}>
                  {new Date(selectedGroupDetail.cycleSummary.lastPayoutCompletedAt).toLocaleDateString()}
                </Text>
              </View>
            ) : null}
          </View>
          {!selectedGroupDetail.currentUser.hasConsented ? (
            <>
              {selectedGroupDetail.group.adminFeeEnabled ? (
                <View style={styles.groupDetailPanel}>
                  <Text style={styles.cardKicker}>How do you want to pay the admin fee?</Text>
                  <View style={styles.segmentedControl}>
                    <AuthModeButton
                      active={joinAdminFeeMode === "TOP_UP"}
                      label="With contribution"
                      onPress={() => setJoinAdminFeeMode("TOP_UP")}
                    />
                    <AuthModeButton
                      active={joinAdminFeeMode === "DEDUCT_FROM_PAYOUT"}
                      label="From my turn"
                      onPress={() => setJoinAdminFeeMode("DEDUCT_FROM_PAYOUT")}
                    />
                  </View>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={disabled}
                onPress={onConsent}
                style={[styles.primaryButton, disabled && styles.buttonDisabled]}
              >
                {isSubmitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Store join consent</Text>}
              </Pressable>
            </>
          ) : null}
          {selectedGroupDetail.currentUser.canJoin ? (
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              onPress={onJoin}
              style={[styles.primaryButton, disabled && styles.buttonDisabled]}
            >
              {isSubmitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Join group</Text>}
            </Pressable>
          ) : null}
          {!selectedGroupDetail.currentUser.isMember && !pendingRequest ? (
            <>
              <Field label="Join request message" onChangeText={setJoinMessage} value={joinMessage} />
              <Pressable
                accessibilityRole="button"
                disabled={disabled}
                onPress={onRequestJoin}
                style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
              >
                <Text style={styles.secondaryButtonText}>Request admin review</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function P2PLoansCard({
  agreements,
  borrowerEmail,
  borrowerPhone,
  borrowerWhatsappOptIn,
  currentUserId,
  disabled,
  dueAt,
  interestAmount,
  isSubmitting,
  onCancel,
  onEvaluate,
  onPropose,
  onRepay,
  onRespond,
  principalAmount,
  purpose,
  repaymentAmount,
  setBorrowerEmail,
  setBorrowerPhone,
  setBorrowerWhatsappOptIn,
  setDueAt,
  setInterestAmount,
  setPrincipalAmount,
  setPurpose,
  setRepaymentAmount
}: {
  agreements: P2PAgreementsMineListResponse["agreements"];
  borrowerEmail: string;
  borrowerPhone: string;
  borrowerWhatsappOptIn: boolean;
  currentUserId: string;
  disabled: boolean;
  dueAt: string;
  interestAmount: string;
  isSubmitting: boolean;
  onCancel: (agreementId: string) => void;
  onEvaluate: (agreementId: string) => void;
  onPropose: () => void;
  onRepay: (agreementId: string) => void;
  onRespond: (agreementId: string, status: "ACCEPTED" | "DECLINED") => void;
  principalAmount: string;
  purpose: string;
  repaymentAmount: string;
  setBorrowerEmail: (value: string) => void;
  setBorrowerPhone: (value: string) => void;
  setBorrowerWhatsappOptIn: (value: boolean) => void;
  setDueAt: (value: string) => void;
  setInterestAmount: (value: string) => void;
  setPrincipalAmount: (value: string) => void;
  setPurpose: (value: string) => void;
  setRepaymentAmount: (value: string) => void;
}) {
  type LendingFilter = "all" | "active" | "lending" | "borrowing" | "completed";
  const [filter, setFilter] = useState<LendingFilter>("all");
  const [proposeOpen, setProposeOpen] = useState(false);

  const stats = agreements.reduce(
    (acc, a) => {
      const isLender = a.lenderId === currentUserId;
      if (isLender) acc.lent += a.principalAmount;
      else acc.borrowed += a.principalAmount;
      acc.outstanding += a.outstanding;
      if (a.status === "ACTIVE" || a.status === "PROPOSED") acc.active += 1;
      return acc;
    },
    { lent: 0, borrowed: 0, outstanding: 0, active: 0 }
  );

  const filtered = agreements.filter((a) => {
    const isLender = a.lenderId === currentUserId;
    if (filter === "all") return true;
    if (filter === "active") return a.status === "ACTIVE" || a.status === "PROPOSED";
    if (filter === "lending") return isLender;
    if (filter === "borrowing") return !isLender;
    if (filter === "completed") return a.status === "COMPLETED";
    return true;
  });

  function statusPalette(status: string): { color: string; label: string } {
    if (status === "COMPLETED") return { color: theme.success, label: "Completed" };
    if (status === "ACTIVE") return { color: theme.primary, label: "Active" };
    if (status === "PROPOSED") return { color: theme.warning, label: "Proposed" };
    if (status === "DEFAULTED") return { color: theme.danger, label: "Defaulted" };
    return { color: theme.onSurfaceVariant, label: status };
  }

  return (
    <View>
      {/* Summary strip */}
      <View style={styles.lendingSummaryStrip}>
        <View style={[styles.lendingSummaryCard, styles.lendingSummaryFeature]}>
          <Text style={styles.lendingSummaryEyebrowLight}>OUTSTANDING</Text>
          <Text style={styles.lendingSummaryValueLight}>₦{stats.outstanding.toLocaleString()}</Text>
          <Text style={styles.lendingSummaryFootLight}>
            {stats.active} active agreement{stats.active === 1 ? "" : "s"}
          </Text>
        </View>
        <View style={styles.lendingSummaryRow}>
          <View style={styles.lendingSummaryCard}>
            <Text style={styles.lendingSummaryEyebrow}>YOU'VE LENT</Text>
            <Text style={styles.lendingSummaryValue}>₦{stats.lent.toLocaleString()}</Text>
          </View>
          <View style={styles.lendingSummaryCard}>
            <Text style={styles.lendingSummaryEyebrow}>BORROWED</Text>
            <Text style={styles.lendingSummaryValue}>₦{stats.borrowed.toLocaleString()}</Text>
          </View>
        </View>
      </View>

      {/* Filter pills */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.lendingFilters}
        contentContainerStyle={styles.lendingFiltersContent}
      >
        {(
          [
            ["all", "All"],
            ["active", "Active"],
            ["lending", "Lending"],
            ["borrowing", "Borrowing"],
            ["completed", "Completed"],
          ] as const
        ).map(([key, label]) => {
          const active = filter === key;
          return (
            <Pressable
              accessibilityRole="button"
              key={key}
              onPress={() => setFilter(key)}
              style={[styles.lendingFilterPill, active && styles.lendingFilterPillActive]}
            >
              <Text style={[styles.lendingFilterPillText, active && styles.lendingFilterPillTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Agreements list */}
      {filtered.length === 0 ? (
        <View style={styles.lendingEmpty}>
          <View style={styles.lendingEmptyIcon}>
            <Text style={styles.lendingEmptyIconText}>↔</Text>
          </View>
          <Text style={styles.lendingEmptyTitle}>
            {agreements.length === 0 ? "No agreements yet" : "Nothing matches this filter"}
          </Text>
          <Text style={styles.lendingEmptyBody}>
            {agreements.length === 0
              ? "Propose your first lending agreement below to get started."
              : "Try another filter above."}
          </Text>
        </View>
      ) : (
        filtered.map((agreement) => {
          const isLender = agreement.lenderId === currentUserId;
          const palette = statusPalette(agreement.status);
          const dueDate = new Date(agreement.dueAt);
          const isOverdue = (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") && dueDate < new Date();
          const total = agreement.principalAmount + (agreement.interestAmount ?? 0);
          const paidPct =
            total > 0 ? Math.max(0, Math.min(100, Math.round(((total - agreement.outstanding) / total) * 100))) : 0;
          return (
            <View key={agreement.id} style={styles.lendingCard}>
              <View style={[styles.lendingCardStripe, { backgroundColor: palette.color }]} />
              <View style={styles.lendingCardBody}>
                <View style={styles.lendingCardHead}>
                  <View style={[styles.lendingCardRolePill, isLender ? styles.lendingRoleLender : styles.lendingRoleBorrower]}>
                    <Text
                      style={[
                        styles.lendingCardRoleText,
                        { color: isLender ? theme.primary : theme.onSurfaceVariant },
                      ]}
                    >
                      {isLender ? "LENDING" : "BORROWING"}
                    </Text>
                  </View>
                  <Text style={[styles.lendingCardStatus, { color: isOverdue ? theme.danger : palette.color }]}>
                    {isOverdue ? "OVERDUE" : palette.label.toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.lendingCardPrincipalLabel}>PRINCIPAL</Text>
                <Text style={styles.lendingCardPrincipal}>₦{agreement.principalAmount.toLocaleString()}</Text>
                <View style={styles.lendingCardMeta}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lendingCardMetaLabel}>OUTSTANDING</Text>
                    <Text style={styles.lendingCardMetaValue}>₦{agreement.outstanding.toLocaleString()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lendingCardMetaLabel}>DUE</Text>
                    <Text style={styles.lendingCardMetaValue}>{dueDate.toLocaleDateString()}</Text>
                  </View>
                </View>
                <View style={styles.lendingCardProgressRow}>
                  <Text style={styles.lendingCardProgressLabel}>Repayment</Text>
                  <Text style={styles.lendingCardProgressLabel}>{paidPct}%</Text>
                </View>
                <View style={styles.lendingCardTrack}>
                  <View style={[styles.lendingCardFill, { width: `${paidPct}%`, backgroundColor: palette.color }]} />
                </View>

                {!isLender && agreement.status === "PROPOSED" ? (
                  <View style={styles.lendingCardActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onRespond(agreement.id, "ACCEPTED")}
                      style={styles.lendingActionPrimary}
                    >
                      <Text style={styles.lendingActionPrimaryText}>Accept</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => onRespond(agreement.id, "DECLINED")}
                      style={styles.lendingActionGhost}
                    >
                      <Text style={styles.lendingActionGhostText}>Decline</Text>
                    </Pressable>
                  </View>
                ) : null}
                {isLender && agreement.status === "PROPOSED" ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onCancel(agreement.id)}
                    style={[styles.lendingActionGhost, { marginTop: 12 }]}
                  >
                    <Text style={styles.lendingActionGhostText}>Cancel</Text>
                  </Pressable>
                ) : null}
                {!isLender && agreement.status === "ACTIVE" ? (
                  <View style={{ marginTop: 12, gap: 8 }}>
                    <Field
                      keyboardType="phone-pad"
                      label="Repayment amount"
                      onChangeText={setRepaymentAmount}
                      value={repaymentAmount}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={disabled}
                      onPress={() => onRepay(agreement.id)}
                      style={[styles.lendingActionPrimary, disabled && styles.buttonDisabled]}
                    >
                      <Text style={styles.lendingActionPrimaryText}>Make repayment</Text>
                    </Pressable>
                  </View>
                ) : null}
                {isOverdue && agreement.status === "ACTIVE" ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onEvaluate(agreement.id)}
                    style={[styles.lendingActionGhost, { marginTop: 12 }]}
                  >
                    <Text style={styles.lendingActionGhostText}>Evaluate overdue</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        })
      )}

      {/* Propose CTA / form */}
      {!proposeOpen ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setProposeOpen(true)}
          style={[styles.primaryButton, { marginTop: 16 }]}
        >
          <Text style={styles.primaryButtonText}>+ Propose a lending agreement</Text>
        </Pressable>
      ) : (
        <View style={[styles.card, { marginTop: 16 }]}>
          <View style={styles.cardHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardKicker}>Propose a lending agreement</Text>
              <Text style={styles.cardTitle}>New agreement</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setProposeOpen(false)} style={styles.walletActionClose}>
              <Text style={styles.walletActionCloseText}>✕</Text>
            </Pressable>
          </View>
          <Field keyboardType="email-address" label="Borrower email" onChangeText={setBorrowerEmail} value={borrowerEmail} />
          <Field keyboardType="phone-pad" label="Principal (NGN)" onChangeText={setPrincipalAmount} value={principalAmount} />
          <Field keyboardType="phone-pad" label="Interest (NGN)" onChangeText={setInterestAmount} value={interestAmount} />
          <DateField label="Due date" mode="future" onChange={setDueAt} value={dueAt} />
          <Field label="Purpose (optional)" onChangeText={setPurpose} value={purpose} />
          <Field
            keyboardType="phone-pad"
            label="Borrower phone (optional)"
            onChangeText={setBorrowerPhone}
            value={borrowerPhone}
          />
          <Pressable
            accessibilityRole="button"
            disabled={disabled || !borrowerPhone.trim()}
            onPress={() => setBorrowerWhatsappOptIn(!borrowerWhatsappOptIn)}
            style={[
              styles.preferenceButton,
              borrowerWhatsappOptIn && styles.preferenceButtonActive,
              (disabled || !borrowerPhone.trim()) && styles.buttonDisabled,
            ]}
          >
            <Text style={[styles.preferenceButtonText, borrowerWhatsappOptIn && styles.preferenceButtonTextActive]}>
              {borrowerWhatsappOptIn ? "WhatsApp invite will be sent" : "Send WhatsApp invite"}
            </Text>
            <Text style={styles.groupMeta}>Only if this number is on WhatsApp</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            disabled={disabled}
            onPress={onPropose}
            style={[styles.primaryButton, disabled && styles.buttonDisabled]}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Propose agreement</Text>
            )}
          </Pressable>
        </View>
      )}
    </View>
  );
}

const reportCategoryMeta: Record<ReportCategory, { label: string; icon: string; hint: string }> = {
  FRAUD: { label: "Fraud", icon: "⚠", hint: "Suspected scam, impersonation, or stolen funds." },
  PAYMENT_DISPUTE: { label: "Payment dispute", icon: "₦", hint: "Disagreement about a contribution, payout, or repayment." },
  HARASSMENT: { label: "Harassment", icon: "✋", hint: "Threats, abuse, or repeated unwanted contact." },
  MISCONDUCT: { label: "Misconduct", icon: "!", hint: "Group or cooperative rules being broken." },
  OTHER: { label: "Other", icon: "?", hint: "Anything else you want our team to review." },
};

function ReportsCard({
  category,
  description,
  disabled,
  isSubmitting,
  myReports,
  onFile,
  setCategory,
  setDescription
}: {
  category: ReportCategory;
  description: string;
  disabled: boolean;
  isSubmitting: boolean;
  myReports: ReportsMineListResponse["reports"];
  onFile: () => void;
  setCategory: (value: ReportCategory) => void;
  setDescription: (value: string) => void;
}) {
  return (
    <View>
      <View style={styles.reportsStatsRow}>
        {(["OPEN", "UNDER_REVIEW", "RESOLVED"] as const).map((status) => {
          const count = myReports.filter((r) => (status === "OPEN" ? r.status === "OPEN" : r.status === status)).length;
          const label = status === "OPEN" ? "Open" : status === "UNDER_REVIEW" ? "Under review" : "Resolved";
          return (
            <View key={status} style={styles.reportsStatCard}>
              <Text style={styles.reportsStatLabel}>{label}</Text>
              <Text style={styles.reportsStatValue}>{count}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>File a new report</Text>
        <Text style={styles.body}>Choose a category, then describe what happened.</Text>

        <View style={styles.reportsCategoryGrid}>
          {reportCategories.map((option) => {
            const meta = reportCategoryMeta[option];
            const selected = category === option;
            return (
              <Pressable
                accessibilityRole="button"
                key={option}
                onPress={() => setCategory(option)}
                style={[styles.reportsCategoryCard, selected && styles.reportsCategoryCardActive]}
              >
                <View style={[styles.reportsCategoryIcon, selected && styles.reportsCategoryIconActive]}>
                  <Text style={styles.reportsCategoryIconText}>{meta.icon}</Text>
                </View>
                <Text style={styles.reportsCategoryTitle}>{meta.label}</Text>
                <Text style={styles.reportsCategoryHint}>{meta.hint}</Text>
              </Pressable>
            );
          })}
        </View>

        <Field label="What happened? (minimum 10 characters)" onChangeText={setDescription} value={description} />

        <Pressable
          accessibilityRole="button"
          disabled={disabled || description.trim().length < 10}
          onPress={onFile}
          style={[styles.primaryButton, (disabled || description.trim().length < 10) && styles.buttonDisabled]}
        >
          {isSubmitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>File report</Text>}
        </Pressable>
      </View>

      <View style={{ marginTop: 8 }}>
        <Text style={styles.reportsHistoryHeading}>History</Text>
        {myReports.length ? (
          myReports.map((report) => {
            const meta = reportCategoryMeta[report.category as ReportCategory] ?? {
              label: report.category,
              icon: "!",
              hint: "",
            };
            const tone =
              report.status === "RESOLVED"
                ? theme.primary
                : report.status === "OPEN" || report.status === "UNDER_REVIEW"
                ? theme.tertiary
                : theme.onSurfaceVariant;
            const statusLabel =
              report.status === "RESOLVED"
                ? "Resolved"
                : report.status === "UNDER_REVIEW"
                ? "Under review"
                : report.status === "OPEN"
                ? "Open"
                : report.status;
            return (
              <View key={report.id} style={styles.reportsHistoryCard}>
                <View style={styles.reportsHistoryIcon}>
                  <Text style={styles.reportsHistoryIconText}>{meta.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.reportsHistoryHead}>
                    <Text style={styles.reportsHistoryTitle}>{meta.label}</Text>
                    <Text style={[styles.reportsHistoryStatus, { color: tone }]}>● {statusLabel}</Text>
                  </View>
                  <Text style={styles.reportsHistoryDescription}>{report.description}</Text>
                  {report.resolutionNotes ? (
                    <View style={styles.reportsHistoryResolution}>
                      <Text style={styles.reportsHistoryResolutionLabel}>RESOLUTION</Text>
                      <Text style={styles.reportsHistoryResolutionText}>{report.resolutionNotes}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyText}>No reports filed yet.</Text>
        )}
      </View>
    </View>
  );
}

function CooperativesCard({
  cooperatives,
  currentUserId,
  disabled,
  governanceReason,
  inviteEmail,
  isSubmitting,
  legalName,
  myInvitations,
  name,
  onCastVote,
  onCreate,
  onInvite,
  onPromote,
  onProposeDemotion,
  onProposeRemoval,
  onRespondToInvitation,
  onSelect,
  proposals,
  registrationCertificateReference,
  registrationNumber,
  selectedCooperative,
  setGovernanceReason,
  setInviteEmail,
  setLegalName,
  setName,
  setRegistrationCertificateReference,
  setRegistrationNumber,
  setTin,
  tin
}: {
  cooperatives: CooperativesListResponse["cooperatives"];
  currentUserId: string;
  disabled: boolean;
  governanceReason: string;
  inviteEmail: string;
  isSubmitting: boolean;
  legalName: string;
  myInvitations: CooperativeMyInvitationsListResponse["invitations"];
  name: string;
  onCastVote: (proposalId: string, vote: "APPROVE" | "REJECT") => void;
  onCreate: () => void;
  onInvite: () => void;
  onPromote: (memberId: string) => void;
  onProposeDemotion: (memberId: string) => void;
  onProposeRemoval: (memberId: string) => void;
  onRespondToInvitation: (invitationId: string, status: "ACCEPTED" | "DECLINED") => void;
  onSelect: (cooperativeId: string) => void;
  proposals: CooperativeProposalsListResponse["proposals"];
  registrationCertificateReference: string;
  registrationNumber: string;
  selectedCooperative: CooperativeDetailResponse | null;
  setGovernanceReason: (value: string) => void;
  setInviteEmail: (value: string) => void;
  setLegalName: (value: string) => void;
  setName: (value: string) => void;
  setRegistrationCertificateReference: (value: string) => void;
  setRegistrationNumber: (value: string) => void;
  setTin: (value: string) => void;
  tin: string;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Cooperatives</Text>
          <Text style={styles.cardTitle}>
            {selectedCooperative ? selectedCooperative.cooperative.name : "No cooperative yet"}
          </Text>
        </View>
      </View>

      {myInvitations.length ? (
        <View style={styles.groupDetailPanel}>
          <Text style={styles.cardKicker}>Pending invitations</Text>
          {myInvitations.map((invitation) => (
            <View key={invitation.id} style={styles.transactionRow}>
              <View>
                <Text style={styles.transactionTitle}>{invitation.cooperativeName}</Text>
                {invitation.message ? <Text style={styles.transactionMeta}>"{invitation.message}"</Text> : null}
              </View>
              <View style={styles.segmentedControl}>
                <AuthModeButton
                  active={false}
                  label="Accept"
                  onPress={() => onRespondToInvitation(invitation.id, "ACCEPTED")}
                />
                <AuthModeButton
                  active={false}
                  label="Decline"
                  onPress={() => onRespondToInvitation(invitation.id, "DECLINED")}
                />
              </View>
            </View>
          ))}
        </View>
      ) : null}

      {cooperatives.length ? (
        <View style={styles.groupList}>
          {cooperatives.map((cooperative) => (
            <Pressable
              accessibilityRole="button"
              key={cooperative.id}
              onPress={() => onSelect(cooperative.id)}
              style={[
                styles.groupButton,
                selectedCooperative?.cooperative.id === cooperative.id && styles.groupButtonActive
              ]}
            >
              <View style={styles.groupText}>
                <Text style={styles.groupName}>{cooperative.name}</Text>
                <Text style={styles.groupMeta}>
                  {cooperative.memberCount} member{cooperative.memberCount === 1 ? "" : "s"}
                </Text>
              </View>
              <View style={[styles.statusPill, statusPillStyle(cooperative.verificationStatus)]}>
                <Text style={[styles.statusPillText, statusPillTextStyle(cooperative.verificationStatus)]}>
                  {cooperative.verificationStatus}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyText}>No cooperatives yet. Create one below.</Text>
      )}

      {selectedCooperative ? (
        <View style={styles.groupDetailPanel}>
          <Text style={styles.cardKicker}>Cooperative detail</Text>
          <StatusRow label="Status" pill value={selectedCooperative.cooperative.status} />
          <StatusRow label="Verification" pill value={selectedCooperative.cooperative.verificationStatus} />
          <StatusRow label="Registration No." value={selectedCooperative.cooperative.registrationNumber} />
          <StatusRow label="Members" value={String(selectedCooperative.cooperative.memberCount)} />
          <StatusRow label="Groups" value={String(selectedCooperative.groups.length)} />
          <StatusRow label="Your role" value={selectedCooperative.currentUser.isAdmin ? "Admin" : "Member"} />
          {selectedCooperative.cooperative.rejectionReason ? (
            <StatusRow label="Rejection reason" value={selectedCooperative.cooperative.rejectionReason} />
          ) : null}
          {selectedCooperative.currentUser.isAdmin ? (
            <>
              <Field keyboardType="email-address" label="Invite member by email" onChangeText={setInviteEmail} value={inviteEmail} />
              <Pressable
                accessibilityRole="button"
                disabled={disabled}
                onPress={onInvite}
                style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
              >
                <Text style={styles.secondaryButtonText}>Send invitation</Text>
              </Pressable>
              <Text style={styles.cardKicker}>Members</Text>
              {selectedCooperative.cooperative.members
                .filter((member) => member.userId !== currentUserId)
                .map((member) => (
                  <View key={member.id} style={styles.transactionRow}>
                    <View style={styles.transactionDetails}>
                      <Text style={styles.transactionTitle}>{member.name}</Text>
                      <Text style={styles.transactionMeta}>{member.role}</Text>
                    </View>
                    <View style={styles.segmentedControl}>
                      {member.role === "MEMBER" ? (
                        <AuthModeButton active={false} label="Promote" onPress={() => onPromote(member.id)} />
                      ) : (
                        <AuthModeButton active={false} label="Demote" onPress={() => onProposeDemotion(member.id)} />
                      )}
                      <AuthModeButton active={false} label="Remove" onPress={() => onProposeRemoval(member.id)} />
                    </View>
                  </View>
                ))}
              <Field label="Reason for demotion/removal proposal (10+ chars)" onChangeText={setGovernanceReason} value={governanceReason} />
              {proposals.length ? (
                <>
                  <Text style={styles.cardKicker}>Governance proposals</Text>
                  {proposals.map((proposal) => {
                    const targetMember = selectedCooperative.cooperative.members.find(
                      (member) => member.id === proposal.targetMemberId
                    );
                    const alreadyVoted = proposal.votes.some((vote) => vote.userId === currentUserId);
                    return (
                      <View key={proposal.id} style={styles.transactionRow}>
                        <View style={styles.transactionDetails}>
                          <Text style={styles.transactionTitle}>
                            {proposal.type === "ADMIN_DEMOTION" ? "Demote" : "Remove"} {targetMember?.name ?? proposal.targetMemberId}
                          </Text>
                          <Text style={styles.transactionMeta}>{proposal.reason}</Text>
                          <Text style={styles.transactionMeta}>
                            {proposal.approveCount} approve / {proposal.rejectCount} reject (need {proposal.quorumRequired})
                          </Text>
                        </View>
                        <View style={[styles.statusPill, statusPillStyle(proposal.state)]}>
                          <Text style={[styles.statusPillText, statusPillTextStyle(proposal.state)]}>{proposal.state}</Text>
                        </View>
                        {proposal.state === "OPEN" && !alreadyVoted ? (
                          <View style={styles.segmentedControl}>
                            <AuthModeButton active={false} label="Approve" onPress={() => onCastVote(proposal.id, "APPROVE")} />
                            <AuthModeButton active={false} label="Reject" onPress={() => onCastVote(proposal.id, "REJECT")} />
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </>
              ) : null}
            </>
          ) : null}
        </View>
      ) : null}

    </View>
  );
}

function CreateGroupCard({
  adminFeeAmount,
  adminFeeEnabled,
  contributionAmount,
  disabled,
  groupName,
  isSubmitting,
  memberCap,
  onCreate,
  setAdminFeeAmount,
  setAdminFeeEnabled,
  setContributionAmount,
  setGroupName,
  setMemberCap
}: {
  adminFeeAmount: string;
  adminFeeEnabled: boolean;
  contributionAmount: string;
  disabled: boolean;
  groupName: string;
  isSubmitting: boolean;
  memberCap: string;
  onCreate: () => void;
  setAdminFeeAmount: (value: string) => void;
  setAdminFeeEnabled: (value: boolean) => void;
  setContributionAmount: (value: string) => void;
  setGroupName: (value: string) => void;
  setMemberCap: (value: string) => void;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Create group</Text>
          <Text style={styles.cardTitle}>Become group admin</Text>
        </View>
      </View>

      <Field label="Group name" onChangeText={setGroupName} value={groupName} />
      <View style={styles.formGrid}>
        <Field keyboardType="phone-pad" label="Contribution" onChangeText={setContributionAmount} value={contributionAmount} />
        <Field keyboardType="phone-pad" label="Members" onChangeText={setMemberCap} value={memberCap} />
      </View>

      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={() => setAdminFeeEnabled(!adminFeeEnabled)}
        style={[styles.preferenceButton, adminFeeEnabled && styles.preferenceButtonActive, disabled && styles.buttonDisabled]}
      >
        <Text style={[styles.preferenceButtonText, adminFeeEnabled && styles.preferenceButtonTextActive]}>
          {adminFeeEnabled ? "Admin fee enabled" : "No Admin Fee"}
        </Text>
        <Text style={styles.groupMeta}>Applies once per full round</Text>
      </Pressable>

      {adminFeeEnabled ? (
        <Field keyboardType="phone-pad" label="Admin fee" onChangeText={setAdminFeeAmount} value={adminFeeAmount} />
      ) : null}

      <StatusRow label="Frequency" value="Monthly" />
      <StatusRow label="Payout" value="Rotational" />
      <StatusRow label="Your role" value="Group admin and member" />

      <Pressable
        accessibilityRole="button"
        disabled={disabled}
        onPress={onCreate}
        style={[styles.primaryButton, disabled && styles.buttonDisabled]}
      >
        {isSubmitting ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.primaryButtonText}>Create group</Text>
        )}
      </Pressable>
    </View>
  );
}

function AdminWorkspaceCard({
  disabled,
  groupDetail,
  isSubmitting,
  onStartGroup,
  role,
  userId
}: {
  disabled: boolean;
  groupDetail: GroupDetailResponse | null;
  isSubmitting: boolean;
  onStartGroup: () => void;
  role: LoginResponse["user"]["role"];
  userId: string;
}) {
  const isGroupAdmin = Boolean(
    groupDetail?.members.some((member) => member.userId === userId && member.role === "ADMIN")
  );
  const canStart = Boolean(
    groupDetail &&
    groupDetail.group.status === "OPEN" &&
    groupDetail.members.length >= 2 &&
    isGroupAdmin
  );

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Admin workspace</Text>
          <Text style={styles.cardTitle}>{groupDetail ? groupDetail.group.name : "Select a group"}</Text>
        </View>
      </View>

      {groupDetail ? (
        <>
          <StatusRow label="Role" value={isGroupAdmin ? "Group admin" : role} />
          <StatusRow label="Status" value={groupDetail.group.status} pill />
          <StatusRow label="Members" value={`${groupDetail.members.length}/${groupDetail.group.memberCap}`} />
          <StatusRow label="Cycle next" value={groupDetail.cycleSummary.nextAction} />
          <StatusRow
            label="Admin fee"
            value={
              groupDetail.group.adminFeeEnabled
                ? `NGN ${groupDetail.group.adminFeeAmount.toLocaleString()}`
                : "No Admin Fee"
            }
          />
          <StatusRow label="Enforcement" value={describeEnforcementMode(groupDetail.group.enforcementMode)} />
          <Pressable
            accessibilityRole="button"
            disabled={disabled || !canStart}
            onPress={onStartGroup}
            style={[styles.primaryButton, (disabled || !canStart) && styles.buttonDisabled]}
          >
            {isSubmitting ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.primaryButtonText}>Start group</Text>
            )}
          </Pressable>
        </>
      ) : (
        <Text style={styles.emptyText}>Select a group to manage it from mobile.</Text>
      )}
    </View>
  );
}

function CycleReadinessCard({
  currentCycle,
  cycles,
  disabled,
  groupDetail,
  isPaying,
  lastPayment,
  onPay,
  selectedGroup,
  userId
}: {
  currentCycle: PublicContributionCycle | null;
  cycles: PublicContributionCycle[];
  disabled: boolean;
  groupDetail: GroupDetailResponse | null;
  isPaying: boolean;
  lastPayment: ContributionPaymentResponse | null;
  onPay?: () => void;
  selectedGroup: PublicGroup | null;
  userId: string;
}) {
  const isMember = Boolean(groupDetail?.currentUser.isMember);

  if (currentCycle && onPay) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardKicker}>Current cycle</Text>
        <CycleCard
          cycle={currentCycle}
          disabled={disabled}
          isPaying={isPaying}
          lastPayment={lastPayment}
          userId={userId}
          onPay={onPay}
        />
      </View>
    );
  }

  const readiness = getCycleReadiness(selectedGroup, groupDetail, cycles.length, isMember);

  return (
    <View style={styles.card}>
      <Text style={styles.cardKicker}>Current cycle</Text>
      <View style={styles.readinessPanel}>
        <Text style={styles.cardTitle}>{readiness.title}</Text>
        <Text style={styles.emptyText}>{readiness.body}</Text>
        <StatusRow label="Group" value={selectedGroup ? selectedGroup.status : "Not selected"} />
        <StatusRow label="Membership" value={isMember ? "Active member" : "Not joined"} />
        <StatusRow label="Cycles" value={cycles.length ? `${cycles.length} available` : "None yet"} />
        <StatusRow label="Next action" value={readiness.nextAction} />
      </View>
    </View>
  );
}

function getCycleReadiness(
  selectedGroup: PublicGroup | null,
  groupDetail: GroupDetailResponse | null,
  cycleCount: number,
  isMember: boolean
) {
  if (!selectedGroup) {
    return {
      title: "Choose a group",
      body: "Select a visible group to see whether contributions are ready.",
      nextAction: "Select group"
    };
  }

  if (!isMember) {
    return {
      title: "Join required",
      body: "Complete consent and join the group before contribution cycles can appear here.",
      nextAction: groupDetail?.currentUser.canJoin ? "Join group" : "Meet join requirements"
    };
  }

  if (selectedGroup.status === "OPEN") {
    return {
      title: "Waiting for group start",
      body: "You are in the group. A group admin still needs to start it before contribution cycles are created.",
      nextAction: "Admin starts group"
    };
  }

  if (selectedGroup.status === "DRAFT") {
    return {
      title: "Group is still being prepared",
      body: "The group setup is not open for active contribution cycles yet.",
      nextAction: "Admin opens or starts group"
    };
  }

  if (selectedGroup.status === "ACTIVE" && cycleCount === 0) {
    return {
      title: "Cycle setup pending",
      body: "The group is active, but no contribution cycle is available for members yet.",
      nextAction: "Admin creates cycle"
    };
  }

  if (cycleCount > 0) {
    return {
      title: "No payable cycle now",
      body: "Previous cycles exist, but none are currently collecting contributions.",
      nextAction: "Wait for next collection"
    };
  }

  return {
    title: "No active contribution cycle",
    body: "Contribution readiness will appear here when the group starts collecting.",
    nextAction: "Refresh later"
  };
}

const verificationTierCopy: Record<string, { label: string; description: string }> = {
  LEVEL_0: { label: "Registered", description: "Basic account activation: email and phone confirmed." },
  LEVEL_1: { label: "Identity Verified", description: "Government ID and biometric checks complete." },
  LEVEL_2: { label: "Financial Profile", description: "Bank ownership confirmed and transaction history reviewed." },
  LEVEL_3: { label: "Trust Verified", description: "Earned through demonstrated financial conduct over time." }
};
const verificationTierOrder = ["LEVEL_0", "LEVEL_1", "LEVEL_2", "LEVEL_3"];

/**
 * Structure follows the Stitch "ATS Trust Profile" screen from the
 * "Assist Financial Trust Infrastructure" project: hero score callout,
 * a primary-colored breakdown bento, a privacy assurance note, and a
 * verification-tier checklist. The literal circular conic-gradient gauge
 * from that screen was swapped for a plain circular badge — no SVG/chart
 * library is installed in this app, and introducing one was out of scope
 * for this pass (content/structure only, no new dependencies).
 */
function ScoreCard({ score }: { score: AssistScoreResponse | null }) {
  if (!score) {
    return (
      <View style={styles.scoreCard}>
        <Text style={styles.cardKicker}>Trust Score</Text>
        <Text style={styles.scoreValue}>---</Text>
      </View>
    );
  }

  const { components } = score.score;
  const currentTierIndex = verificationTierOrder.indexOf(score.score.verificationLevel);
  const breakdown = [
    { label: "Identity", value: components.identityTrust, max: 20 },
    { label: "Reliability", value: components.contributionReliability, max: 35 },
    { label: "Community", value: components.communityTrust, max: 15 }
  ];

  return (
    <View style={styles.scoreCard}>
      <View style={styles.trustHero}>
        <View style={styles.trustTierBadgeRow}>
          <View style={styles.trustTierDot} />
          <Text style={styles.trustTierLabel}>{verificationTierCopy[score.score.verificationLevel]?.label ?? "Registered"}</Text>
        </View>
        <View style={styles.trustGaugeCircle}>
          <Text style={styles.trustGaugeValue}>{score.score.score}</Text>
          <Text style={styles.trustGaugeUnit}>/ 100</Text>
        </View>
        <Text style={styles.trustGaugeCaption}>Trust Score</Text>
        <View style={styles.confidencePill}>
          <Text style={styles.confidenceText}>{score.score.confidence} confidence</Text>
        </View>
      </View>

      <View style={styles.trustBreakdownCard}>
        <Text style={styles.trustBreakdownTitle}>ATS Breakdown</Text>
        <View style={styles.trustBreakdownGrid}>
          {breakdown.map((item) => {
            const percent = Math.max(0, Math.min(100, (item.value / item.max) * 100));
            return (
              <View key={item.label} style={styles.trustBreakdownItem}>
                <Text style={styles.trustBreakdownLabel}>{item.label}</Text>
                <Text style={styles.trustBreakdownValue}>{item.value}</Text>
                <View style={styles.trustBreakdownTrack}>
                  <View style={[styles.trustBreakdownFill, { width: `${percent}%` }]} />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.privacyCard}>
        <View style={styles.privacyIconBadge}>
          <Text style={styles.privacyIconText}>i</Text>
        </View>
        <View style={styles.privacyTextBlock}>
          <Text style={styles.privacyTitle}>Privacy Assurance</Text>
          <Text style={styles.privacyBody}>
            Assist NG never stores raw NIN, BVN, or document images — only the derived verification result.
          </Text>
        </View>
      </View>

      <Text style={styles.verificationFrameworkTitle}>Verification Framework</Text>
      <View style={styles.verificationGrid}>
        {verificationTierOrder.map((tier, index) => {
          const copy = verificationTierCopy[tier];
          const isCompleted = index < currentTierIndex;
          const isActive = index === currentTierIndex;
          const isLocked = index > currentTierIndex;
          return (
            <View
              key={tier}
              style={[
                styles.verificationTierCard,
                isActive && styles.verificationTierCardActive,
                isLocked && styles.verificationTierCardLocked
              ]}
            >
              <Text style={styles.verificationTierLevel}>Level {index}</Text>
              <Text style={[styles.verificationTierName, isLocked && styles.verificationTierNameLocked]}>{copy.label}</Text>
              <Text style={styles.verificationTierDescription}>{copy.description}</Text>
              <Text
                style={[
                  styles.verificationTierStatus,
                  isCompleted && styles.verificationTierStatusCompleted,
                  isLocked && styles.verificationTierStatusLocked
                ]}
              >
                {isCompleted ? "Completed" : isActive ? "Current tier" : "Locked"}
              </Text>
            </View>
          );
        })}
      </View>

      <View style={styles.eventStrip}>
        {score.events.slice(0, 3).map((event) => (
          <View key={event.id} style={styles.eventPill}>
            <Text style={styles.eventType}>{event.eventType}</Text>
            <Text style={styles.eventPoints}>{event.points > 0 ? `+${event.points}` : event.points}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function NotificationsCard({
  disabled,
  notifications,
  onCloseDetail,
  onMarkRead,
  onSelect,
  selectedNotification
}: {
  disabled: boolean;
  notifications: NotificationsListResponse;
  onCloseDetail: () => void;
  onMarkRead: (notificationId: string) => void;
  onSelect: (notification: PublicNotification) => void;
  selectedNotification: PublicNotification | null;
}) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Notifications</Text>
          <Text style={styles.cardTitle}>{notifications.unreadCount} unread</Text>
        </View>
      </View>
      {notifications.notifications.length ? (
        <View style={styles.notificationList}>
          {notifications.notifications.slice(0, 5).map((notification) => (
            <View
              key={notification.id}
              style={[
                styles.notificationRow,
                selectedNotification?.id === notification.id && styles.notificationRowActive
              ]}
            >
              <Pressable
                accessibilityRole="button"
                onPress={() => onSelect(notification)}
                style={styles.notificationText}
              >
                <Text style={styles.notificationTitle}>{notification.title}</Text>
                <Text style={styles.groupMeta}>
                  {notification.type} / {notification.readAt ? "Read" : "Unread"}
                </Text>
                <Text style={styles.emptyText}>{notification.body}</Text>
              </Pressable>
              {!notification.readAt ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={disabled}
                  onPress={() => onMarkRead(notification.id)}
                  style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
                >
                  <Text style={styles.secondaryButtonText}>Read</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyText}>No notifications yet.</Text>
      )}
      {selectedNotification ? (
        <View style={styles.notificationDetail}>
          <View style={styles.cardHeader}>
            <View style={styles.notificationText}>
              <Text style={styles.cardKicker}>{selectedNotification.type}</Text>
              <Text style={styles.notificationTitle}>{selectedNotification.title}</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              onPress={onCloseDetail}
              style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
            >
              <Text style={styles.secondaryButtonText}>Close</Text>
            </Pressable>
          </View>
          <Text style={styles.body}>{selectedNotification.body}</Text>
          <StatusRow
            label="Status"
            value={selectedNotification.readAt ? "Read" : "Unread"}
          />
          <StatusRow
            label="Created"
            value={new Date(selectedNotification.createdAt).toLocaleString()}
          />
          {selectedNotification.deliveries.length ? (
            <View style={styles.deliveryList}>
              {selectedNotification.deliveries.map((delivery) => (
                <StatusRow
                  key={delivery.id}
                  label={delivery.channel}
                  value={`${delivery.status}${delivery.provider ? ` / ${delivery.provider}` : ""}`}
                />
              ))}
            </View>
          ) : (
            <StatusRow label="Delivery" value="No attempts yet" />
          )}
          {selectedNotification.readAt ? (
            <StatusRow label="Read at" value={new Date(selectedNotification.readAt).toLocaleString()} />
          ) : (
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              onPress={() => onMarkRead(selectedNotification.id)}
              style={[styles.primaryButton, disabled && styles.buttonDisabled]}
            >
              <Text style={styles.primaryButtonText}>Mark as read</Text>
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

function NotificationPreferencesCard({
  disabled,
  onToggle,
  preference
}: {
  disabled: boolean;
  onToggle: (key: "emailEnabled" | "inAppEnabled" | "pushEnabled" | "smsEnabled") => void;
  preference: NotificationPreferenceResponse["preference"] | null;
}) {
  const rows = [
    { key: "inAppEnabled", label: "In-app" },
    { key: "emailEnabled", label: "Email" },
    { key: "smsEnabled", label: "SMS" },
    { key: "pushEnabled", label: "Push" }
  ] as const;

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Notification preferences</Text>
          <Text style={styles.cardTitle}>Delivery channels</Text>
        </View>
      </View>
      {preference ? (
        <View style={styles.preferenceGrid}>
          {rows.map((row) => (
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              key={row.key}
              onPress={() => onToggle(row.key)}
              style={[
                styles.preferenceButton,
                preference[row.key] && styles.preferenceButtonActive,
                disabled && styles.buttonDisabled
              ]}
            >
              <Text
                style={[
                  styles.preferenceButtonText,
                  preference[row.key] && styles.preferenceButtonTextActive
                ]}
              >
                {row.label}
              </Text>
              <Text style={styles.groupMeta}>{preference[row.key] ? "On" : "Off"}</Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <Text style={styles.emptyText}>Preferences will load after sign in.</Text>
      )}
    </View>
  );
}

function CycleCard({
  cycle,
  disabled,
  isPaying,
  lastPayment,
  onPay,
  userId
}: {
  cycle: PublicContributionCycle;
  disabled: boolean;
  isPaying: boolean;
  lastPayment: ContributionPaymentResponse | null;
  onPay: () => void;
  userId: string;
}) {
  const collectionPercent = Math.min(
    100,
    Math.round((cycle.collectedTotal / Math.max(cycle.expectedTotal, 1)) * 100)
  );
  const hasPaid = cycle.payments.some((payment) => payment.userId === userId && payment.status === "PAID");
  const canPay = !hasPaid && ["COLLECTING", "GRACE", "NEEDS_ATTENTION"].includes(cycle.state);
  const payoutStatus = cycle.payout?.status ?? (cycle.state === "READY_TO_PAY" ? "Ready" : "Pending");

  return (
    <View style={styles.cycleCard}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cycleTitle}>Cycle {cycle.cycleNumber}</Text>
          <View style={[styles.statusPill, statusPillStyle(cycle.state)]}>
            <Text style={[styles.statusPillText, statusPillTextStyle(cycle.state)]}>{cycle.state}</Text>
          </View>
        </View>
        <Text style={styles.progressValue}>{collectionPercent}%</Text>
      </View>
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${collectionPercent}%` }]} />
      </View>
      <StatusRow label="Collected" value={`NGN ${cycle.collectedTotal.toLocaleString()}`} />
      <StatusRow label="Expected" value={`NGN ${cycle.expectedTotal.toLocaleString()}`} />
      <StatusRow label="Admin fees" value={cycle.adminFeeEnabled ? `NGN ${cycle.adminFeeTotalAmount.toLocaleString()}` : "No Admin Fee"} />
      {cycle.lateFeeTotalAmount > 0 ? (
        <StatusRow label="Late fees" value={`NGN ${cycle.lateFeeTotalAmount.toLocaleString()}`} />
      ) : null}
      <StatusRow
        label="Fee mode"
        value={
          !cycle.adminFeeEnabled
            ? "No Admin Fee"
            : cycle.adminFeeMode === "TOP_UP"
              ? "Added once at round start"
              : "Deducted once from recipient turn"
        }
      />
      <StatusRow label="Recipient" value={cycle.recipientName} />
      <StatusRow label="Your payment" value={hasPaid ? "Paid" : "Pending"} />
      <StatusRow label="Payout" value={payoutStatus} pill />
      {cycle.payout ? (
        <>
          <StatusRow label="Payout amount" value={`NGN ${cycle.payout.amount.toLocaleString()}`} />
          <StatusRow
            label="Completed"
            value={cycle.payout.completedAt ? new Date(cycle.payout.completedAt).toLocaleString() : "Pending"}
          />
        </>
      ) : null}
      <Pressable
        accessibilityRole="button"
        disabled={disabled || !canPay}
        onPress={onPay}
        style={[styles.primaryButton, (disabled || !canPay) && styles.buttonDisabled]}
      >
        {isPaying ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <Text style={styles.primaryButtonText}>
            {cycle.state === "PAID" ? "Payout completed" : hasPaid ? "Already paid" : "Pay contribution"}
          </Text>
        )}
      </Pressable>
      {lastPayment?.cycle.id === cycle.id ? (
        <View style={styles.paymentReceipt}>
          <Text style={styles.cardKicker}>Latest payment</Text>
          <StatusRow label="Status" value={lastPayment.payment.status} pill />
          <StatusRow label="Amount" value={`NGN ${lastPayment.payment.amount.toLocaleString()}`} />
          <StatusRow label="Next" value={lastPayment.nextStep} />
        </View>
      ) : null}
    </View>
  );
}

type FieldProps = {
  autoCapitalize?: "none" | "sentences" | "words" | "characters";
  keyboardType?: "default" | "email-address" | "phone-pad";
  label: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  secureTextEntry?: boolean;
  value: string;
};

function Field(props: FieldProps) {
  const [visible, setVisible] = useState(false);

  if (!props.secureTextEntry) {
    return (
      <View style={styles.field}>
        <Text style={styles.label}>{props.label}</Text>
        <TextInput
          autoCapitalize={props.autoCapitalize}
          keyboardType={props.keyboardType}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor={theme.outline}
          style={styles.input}
          value={props.value}
        />
      </View>
    );
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{props.label}</Text>
      <View style={styles.passwordFieldRow}>
        <TextInput
          autoCapitalize="none"
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor={theme.outline}
          secureTextEntry={!visible}
          style={[styles.input, styles.passwordInput]}
          value={props.value}
        />
        <Pressable
          accessibilityLabel={visible ? "Hide password" : "Show password"}
          accessibilityRole="button"
          onPress={() => setVisible((current) => !current)}
          style={styles.passwordToggle}
        >
          <Text style={styles.passwordToggleText}>{visible ? "Hide" : "Show"}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function parseYMD(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDateDisplay(value: string): string {
  const date = parseYMD(value);
  if (!date) return "";
  return `${date.getDate()} ${MONTH_NAMES[date.getMonth()].slice(0, 3)} ${date.getFullYear()}`;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * Calendar-picker replacement for free-text date entry. Keeps the same
 * string contract (value/onChange in "YYYY-MM-DD") as the plain Field it
 * replaces. Pure React Native — works in Expo Go with no native modules.
 */
function DateField({
  label,
  value,
  onChange,
  mode = "any",
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  mode?: "future" | "past" | "any";
}) {
  const [open, setOpen] = useState(false);
  const selected = parseYMD(value);
  const today = startOfDay(new Date());
  const [viewDate, setViewDate] = useState(() => selected ?? today);

  function openPicker() {
    setViewDate(selected ?? today);
    setOpen(true);
  }

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) cells.push(d);

  function isDisabled(day: number): boolean {
    const date = startOfDay(new Date(year, month, day));
    if (mode === "future") return date.getTime() < today.getTime();
    if (mode === "past") return date.getTime() > today.getTime();
    return false;
  }

  function pick(day: number) {
    if (isDisabled(day)) return;
    onChange(formatYMD(new Date(year, month, day)));
    setOpen(false);
  }

  function shiftMonth(delta: number) {
    setViewDate(new Date(year, month + delta, 1));
  }

  function shiftYear(delta: number) {
    setViewDate(new Date(year + delta, month, 1));
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Pressable accessibilityRole="button" onPress={openPicker} style={styles.dateFieldTrigger}>
        <Text style={value ? styles.dateFieldValue : styles.dateFieldPlaceholder}>
          {value ? formatDateDisplay(value) : "Select a date"}
        </Text>
        <Text style={styles.dateFieldIcon}>📅</Text>
      </Pressable>

      <Modal animationType="fade" onRequestClose={() => setOpen(false)} transparent visible={open}>
        <Pressable style={styles.dateModalBackdrop} onPress={() => setOpen(false)}>
          <Pressable style={styles.dateModalCard} onPress={() => undefined}>
            <View style={styles.dateModalHeader}>
              <Pressable accessibilityLabel="Previous year" onPress={() => shiftYear(-1)} style={styles.dateNavButton}>
                <Text style={styles.dateNavText}>«</Text>
              </Pressable>
              <Pressable accessibilityLabel="Previous month" onPress={() => shiftMonth(-1)} style={styles.dateNavButton}>
                <Text style={styles.dateNavText}>‹</Text>
              </Pressable>
              <Text style={styles.dateModalTitle}>{MONTH_NAMES[month]} {year}</Text>
              <Pressable accessibilityLabel="Next month" onPress={() => shiftMonth(1)} style={styles.dateNavButton}>
                <Text style={styles.dateNavText}>›</Text>
              </Pressable>
              <Pressable accessibilityLabel="Next year" onPress={() => shiftYear(1)} style={styles.dateNavButton}>
                <Text style={styles.dateNavText}>»</Text>
              </Pressable>
            </View>

            <View style={styles.dateWeekRow}>
              {WEEKDAY_LABELS.map((wd, i) => (
                <Text key={`${wd}-${i}`} style={styles.dateWeekLabel}>{wd}</Text>
              ))}
            </View>

            <View style={styles.dateGrid}>
              {cells.map((day, index) => {
                if (day === null) return <View key={`empty-${index}`} style={styles.dateCell} />;
                const disabled = isDisabled(day);
                const isSelected =
                  selected != null &&
                  selected.getFullYear() === year &&
                  selected.getMonth() === month &&
                  selected.getDate() === day;
                const isToday =
                  today.getFullYear() === year && today.getMonth() === month && today.getDate() === day;
                return (
                  <Pressable
                    accessibilityRole="button"
                    disabled={disabled}
                    key={`day-${day}`}
                    onPress={() => pick(day)}
                    style={[styles.dateCell, isSelected && styles.dateCellSelected]}
                  >
                    <Text
                      style={[
                        styles.dateCellText,
                        disabled && styles.dateCellDisabled,
                        isToday && !isSelected && styles.dateCellToday,
                        isSelected && styles.dateCellTextSelected,
                      ]}
                    >
                      {day}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dateModalFooter}>
              <Pressable
                accessibilityRole="button"
                disabled={mode === "past"}
                onPress={() => { onChange(formatYMD(today)); setOpen(false); }}
                style={[styles.dateFooterButton, mode === "past" && styles.buttonDisabled]}
              >
                <Text style={styles.dateFooterButtonText}>Today</Text>
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={styles.dateFooterButton}>
                <Text style={styles.dateFooterButtonText}>Close</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function describeEnforcementMode(mode: string) {
  switch (mode) {
    case "LENIENT":
      return "Lenient (24h grace, small ATS penalty)";
    case "STRICT":
      return "Strict (no grace, immediate default, larger ATS penalty)";
    default:
      return "Standard (24h grace, medium ATS penalty)";
  }
}

function describeTransaction(transaction: { type: string; providerReference: string | null }) {
  const reference = transaction.providerReference ?? "";
  if (reference.startsWith("mock-deposit")) {
    return "Deposit";
  }
  if (reference.startsWith("mock-withdrawal")) {
    return "Withdrawal";
  }
  if (reference.startsWith("mock-payout")) {
    return "Payout";
  }
  if (reference.startsWith("mock-recovery")) {
    return "Recovery debit";
  }
  return transaction.type === "CREDIT" ? "Credit" : "Contribution";
}

function statusPillStyle(status: string) {
  switch (status) {
    case "COMPLETED":
    case "SUCCEEDED":
    case "READY_TO_PAY":
    case "PAID":
    case "APPROVED":
    case "ACTIVE":
      return { backgroundColor: "rgba(0, 212, 178, 0.16)" };
    case "PENDING":
    case "COLLECTING":
    case "GRACE":
    case "PAYOUT_PENDING":
    case "OPEN":
      return { backgroundColor: "rgba(255, 159, 67, 0.18)" };
    case "FAILED":
    case "NEEDS_ATTENTION":
    case "MEMBER_EXIT_REVIEW":
    case "REJECTED":
    case "EXPIRED":
    case "CANCELLED":
      return { backgroundColor: "rgba(255, 77, 77, 0.14)" };
    default:
      return { backgroundColor: "rgba(99, 115, 129, 0.14)" };
  }
}

function statusPillTextStyle(status: string) {
  switch (status) {
    case "COMPLETED":
    case "SUCCEEDED":
    case "READY_TO_PAY":
    case "PAID":
    case "APPROVED":
    case "ACTIVE":
      return { color: theme.secondary };
    case "PENDING":
    case "COLLECTING":
    case "GRACE":
    case "PAYOUT_PENDING":
    case "OPEN":
      return { color: "#b5650f" };
    case "FAILED":
    case "NEEDS_ATTENTION":
    case "MEMBER_EXIT_REVIEW":
    case "REJECTED":
    case "EXPIRED":
    case "CANCELLED":
      return { color: "#c23a3a" };
    default:
      return { color: theme.onSurfaceVariant };
  }
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={styles.metricValue}>{value}</Text>
    </View>
  );
}

function StatusRow({ label, value, pill }: { label: string; value: string; pill?: boolean }) {
  return (
    <View style={styles.statusRow}>
      <Text style={styles.rowLabel}>{label}</Text>
      {pill ? (
        <View style={[styles.statusPill, statusPillStyle(value)]}>
          <Text style={[styles.statusPillText, statusPillTextStyle(value)]}>{value}</Text>
        </View>
      ) : (
        <Text style={styles.statusValue}>{value}</Text>
      )}
    </View>
  );
}

async function login(email: string, password: string) {
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password })
  });
}

async function register(body: {
  email: string;
  firstName: string;
  lastName: string;
  password: string;
  phone: string;
  role: AccountRole;
}) {
  return apiRequest<RegisterResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function verifyEmail(email: string, token: string) {
  return apiRequest<AuthVerificationResponse>("/auth/verify-email", {
    method: "POST",
    body: JSON.stringify({ email, token })
  });
}

async function verifyPhone(phone: string, otp: string) {
  return apiRequest<AuthVerificationResponse>("/auth/verify-phone", {
    method: "POST",
    body: JSON.stringify({ otp, phone })
  });
}

async function requestPasswordReset(email: string) {
  return apiRequest<{ nextStep: string; message: string }>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email })
  });
}

async function submitPasswordReset(email: string, token: string, newPassword: string) {
  return apiRequest<{ nextStep: string; message: string }>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, token, newPassword })
  });
}

async function getWallet(accessToken: string) {
  return apiRequest<WalletResponse>("/wallets/me", { accessToken });
}

async function depositToWallet(accessToken: string, amount: number) {
  return apiRequest<WalletDepositResponse>("/wallets/me/deposit", {
    accessToken,
    method: "POST",
    body: JSON.stringify({
      amount,
      idempotencyKey: `mobile-deposit-${Date.now()}`
    })
  });
}

async function withdrawFromWallet(accessToken: string, amount: number) {
  return apiRequest<WalletWithdrawResponse>("/wallets/me/withdraw", {
    accessToken,
    method: "POST",
    body: JSON.stringify({
      amount,
      idempotencyKey: `mobile-withdraw-${Date.now()}`
    })
  });
}

async function getWalletTransactions(accessToken: string) {
  return apiRequest<WalletTransactionsListResponse>("/wallets/me/transactions?take=10", { accessToken });
}

async function createWallet(
  accessToken: string,
  body: {
    address: string;
    city: string;
    dateOfBirth: string;
    firstName: string;
    lastName: string;
    lga: string;
    state: string;
  }
) {
  return apiRequest<WalletResponse>("/wallets/create", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function getVerificationStatus(accessToken: string) {
  return apiRequest<VerificationStatusResponse>("/verifications/me", { accessToken });
}

async function verifyIdentity(
  accessToken: string,
  body: {
    bvn: string;
    nin: string;
    selfieReference: string;
  }
) {
  return apiRequest<IdentityVerificationResponse>("/verifications/identity", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function listGroups(accessToken: string) {
  return apiRequest<GroupsListResponse>("/groups", { accessToken });
}

async function createGroup(
  accessToken: string,
  body: {
    adminFeeAmount: number;
    adminFeeEnabled: boolean;
    collectionMethod: "WALLET";
    contributionAmount: number;
    contributionFrequency: "MONTHLY";
    description: string;
    enforcementMode: "STANDARD";
    memberCap: number;
    name: string;
    payoutMethod: "ROTATIONAL";
    trustTier: "STANDARD";
    visibility: "PUBLIC";
  }
) {
  return apiRequest<{ group: PublicGroup; nextStep: "INVITE_OR_START" }>("/groups", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function getGroupDetail(accessToken: string, groupId: string) {
  return apiRequest<GroupDetailResponse>(`/groups/${groupId}`, { accessToken });
}

async function listCooperatives(accessToken: string) {
  return apiRequest<CooperativesListResponse>("/cooperatives", { accessToken });
}

async function createCooperative(
  accessToken: string,
  body: {
    name: string;
    description?: string;
    legalName: string;
    registrationNumber: string;
    tin: string;
    registrationCertificateReference: string;
  }
) {
  return apiRequest<CooperativeResponse>("/cooperatives", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function getCooperativeDetail(accessToken: string, cooperativeId: string) {
  return apiRequest<CooperativeDetailResponse>(`/cooperatives/${cooperativeId}`, { accessToken });
}

async function inviteCooperativeMember(accessToken: string, cooperativeId: string, email: string) {
  return apiRequest<CooperativeInvitationCreateResponse>(`/cooperatives/${cooperativeId}/invitations`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ email })
  });
}

async function promoteCooperativeMember(accessToken: string, cooperativeId: string, memberId: string) {
  return apiRequest<CooperativeMemberPromoteResponse>(`/cooperatives/${cooperativeId}/members/${memberId}/promote`, {
    accessToken,
    method: "POST"
  });
}

async function proposeCooperativeDemotion(accessToken: string, cooperativeId: string, targetMemberId: string, reason: string) {
  return apiRequest<CooperativeProposalCreateResponse>(`/cooperatives/${cooperativeId}/governance/demote`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ targetMemberId, reason })
  });
}

async function proposeCooperativeRemoval(accessToken: string, cooperativeId: string, targetMemberId: string, reason: string) {
  return apiRequest<CooperativeProposalCreateResponse>(`/cooperatives/${cooperativeId}/governance/remove`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ targetMemberId, reason })
  });
}

async function listCooperativeProposals(accessToken: string, cooperativeId: string) {
  return apiRequest<CooperativeProposalsListResponse>(`/cooperatives/${cooperativeId}/governance/proposals`, { accessToken });
}

async function castCooperativeProposalVote(accessToken: string, proposalId: string, vote: "APPROVE" | "REJECT") {
  return apiRequest<CooperativeProposalVoteResponse>(`/cooperatives/proposals/${proposalId}/vote`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ vote })
  });
}

async function proposeP2PAgreement(
  accessToken: string,
  body: {
    borrowerEmail: string;
    principalAmount: number;
    interestAmount?: number;
    purpose?: string;
    dueAt: string;
    borrowerPhone?: string;
    borrowerWhatsappOptIn?: boolean;
  }
) {
  return apiRequest<P2PAgreementCreateResponse>("/p2p-agreements", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function listMyP2PAgreements(accessToken: string) {
  return apiRequest<P2PAgreementsMineListResponse>("/p2p-agreements/mine", { accessToken });
}

async function listMyTradeCreditAgreements(accessToken: string) {
  return apiRequest<TradeCreditAgreementsMineListResponse>("/trade-credit/mine", { accessToken });
}

type ProposeTradeCreditPayload = {
  buyerEmail: string;
  goodsDescription: string;
  creditAmount: number;
  dueAt: string;
  buyerPhone?: string;
  buyerWhatsappOptIn?: boolean;
};

async function proposeTradeCreditAgreement(accessToken: string, payload: ProposeTradeCreditPayload) {
  return apiRequest<TradeCreditAgreementCreateResponse>("/trade-credit", {
    accessToken,
    method: "POST",
    body: JSON.stringify(payload),
  });
}

async function respondToP2PAgreement(accessToken: string, agreementId: string, status: "ACCEPTED" | "DECLINED") {
  return apiRequest<P2PAgreementActionResponse>(`/p2p-agreements/${agreementId}/respond`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ status })
  });
}

async function cancelP2PAgreement(accessToken: string, agreementId: string) {
  return apiRequest<P2PAgreementActionResponse>(`/p2p-agreements/${agreementId}/cancel`, {
    accessToken,
    method: "POST"
  });
}

async function repayP2PAgreement(accessToken: string, agreementId: string, amount: number) {
  return apiRequest<P2PAgreementActionResponse>(`/p2p-agreements/${agreementId}/repay`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ amount, idempotencyKey: `mobile-p2p-repay-${Date.now()}` })
  });
}

async function evaluateP2PAgreement(accessToken: string, agreementId: string) {
  return apiRequest<P2PAgreementActionResponse>(`/p2p-agreements/${agreementId}/evaluate`, {
    accessToken,
    method: "POST"
  });
}

async function listMyCooperativeInvitations(accessToken: string) {
  return apiRequest<CooperativeMyInvitationsListResponse>("/cooperatives/invitations/mine", { accessToken });
}

async function respondToCooperativeInvitation(accessToken: string, invitationId: string, status: "ACCEPTED" | "DECLINED") {
  return apiRequest<CooperativeInvitationRespondResponse>(`/cooperatives/invitations/${invitationId}/respond`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ status })
  });
}

async function createReport(accessToken: string, body: { category: ReportCategory; description: string }) {
  return apiRequest<ReportCreateResponse>("/reports", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function listMyReports(accessToken: string) {
  return apiRequest<ReportsMineListResponse>("/reports/mine", { accessToken });
}

async function consentToJoinGroup(
  accessToken: string,
  groupId: string,
  termsVersion: string,
  adminFeeMode: AdminFeeMode
) {
  return apiRequest<GroupJoinConsentResponse>(`/groups/${groupId}/join-consent`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ adminFeeMode, termsVersion })
  });
}

async function joinGroup(accessToken: string, groupId: string) {
  return apiRequest<GroupJoinResponse>(`/groups/${groupId}/join`, {
    accessToken,
    method: "POST"
  });
}

async function requestToJoinGroup(accessToken: string, groupId: string, message: string) {
  return apiRequest<GroupJoinRequestResponse>(`/groups/${groupId}/join-requests`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ message })
  });
}

async function startGroup(accessToken: string, groupId: string) {
  return apiRequest<{ nextStep: "CREATE_CONTRIBUTION_CYCLES" }>(`/groups/${groupId}/start`, {
    accessToken,
    method: "POST"
  });
}

async function listGroupCycles(accessToken: string, groupId: string) {
  return apiRequest<CyclesListResponse>(`/groups/${groupId}/cycles`, { accessToken });
}

async function listGovernanceProposals(accessToken: string, groupId: string) {
  return apiRequest<GovernanceProposalsListResponse>(`/groups/${groupId}/governance/proposals`, { accessToken });
}

async function castGovernanceVote(accessToken: string, proposalId: string, vote: "APPROVE" | "REJECT") {
  return apiRequest<GovernanceProposalResponse>(`/governance/proposals/${proposalId}/votes`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ vote })
  });
}

async function getMyAssistScore(accessToken: string) {
  return apiRequest<AssistScoreResponse>("/users/me/assist-score", { accessToken });
}

async function getNotifications(accessToken: string) {
  return apiRequest<NotificationsListResponse>("/notifications", { accessToken });
}

async function getNotificationPreference(accessToken: string) {
  return apiRequest<NotificationPreferenceResponse>("/notifications/preferences", { accessToken });
}

async function updateNotificationPreference(
  accessToken: string,
  body: Partial<NotificationPreferenceResponse["preference"]>
) {
  return apiRequest<NotificationPreferenceResponse>("/notifications/preferences", {
    accessToken,
    method: "PATCH",
    body: JSON.stringify(body)
  });
}

async function markNotificationRead(accessToken: string, notificationId: string) {
  return apiRequest<NotificationReadResponse>(`/notifications/${notificationId}/read`, {
    accessToken,
    method: "POST"
  });
}

async function payContribution(accessToken: string, cycleId: string) {
  return apiRequest<ContributionPaymentResponse>(`/cycles/${cycleId}/contributions/pay`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({
      idempotencyKey: `mobile-pay-${cycleId}-${Date.now()}`
    })
  });
}

async function apiRequest<T>(
  path: string,
  options: {
    accessToken?: string;
    body?: string;
    method?: "GET" | "PATCH" | "POST";
  } = {}
) {
  const response = await fetch(`${currentApiBaseUrl}${path}`, {
    method: options.method ?? "GET",
    headers: {
      ...(options.accessToken ? { Authorization: `Bearer ${options.accessToken}` } : {}),
      ...(options.body ? { "Content-Type": "application/json" } : {})
    },
    body: options.body
  });
  const payload = (await response.json()) as ApiEnvelope<T>;

  if (!response.ok || payload.error) {
    throw new Error(payload.error?.message ?? "The Assist NG API request failed.");
  }

  if (!payload.data) {
    throw new Error("The Assist NG API returned an empty response.");
  }

  return payload.data;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#ffffff",
    // RN's SafeAreaView only applies insets on iOS — pad the Android status
    // bar height manually so the toolbar doesn't sit under it.
    paddingTop: Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0
  },
  keyboard: {
    flex: 1
  },
  container: {
    padding: 20,
    paddingBottom: 96
  },
  header: {
    marginBottom: 20,
    paddingHorizontal: 4,
    paddingTop: 8
  },
  eyebrow: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 8,
    textTransform: "uppercase"
  },
  title: {
    color: theme.onSurface,
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -0.5,
    lineHeight: 34,
    marginBottom: 10
  },
  titleStatic: {
    color: theme.onSurface,
    fontSize: 24,
    fontWeight: "800",
    lineHeight: 30
  },
  titleEnding: {
    color: theme.brandOrange,
    fontSize: 34,
    fontWeight: "900",
    lineHeight: 40
  },
  body: {
    color: theme.onSurfaceVariant,
    fontSize: 15,
    lineHeight: 22
  },
  toolbar: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 16,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    marginBottom: 20,
    paddingHorizontal: 14,
    paddingVertical: 12,
    shadowColor: "#001c64",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  },
  greetingRow: {
    marginBottom: 12,
    paddingHorizontal: 4
  },
  greetingHello: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "600"
  },
  greetingName: {
    color: theme.onSurface,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.3,
    marginTop: 2
  },
  authFooterLink: {
    alignItems: "center",
    marginTop: 8,
    padding: 6
  },
  authFooterText: {
    color: theme.onSurfaceVariant,
    fontSize: 13
  },
  authFooterTextStrong: {
    color: theme.primary,
    fontWeight: "800"
  },
  authBackChip: {
    alignSelf: "flex-start",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  authBackChipText: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: "800"
  },
  mobileIntroBanner: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 18,
    flexDirection: "row",
    gap: 14,
    marginBottom: 16,
    padding: 18,
    shadowColor: "#001c64",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 1
  },
  mobileIntroIcon: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 14,
    height: 44,
    justifyContent: "center",
    width: 44
  },
  mobileIntroIconText: {
    color: theme.onPrimary,
    fontSize: 20,
    fontWeight: "800"
  },
  mobileIntroTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginBottom: 4
  },
  mobileIntroBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19
  },
  walletHero: {
    backgroundColor: theme.primary,
    borderRadius: 22,
    marginBottom: 18,
    padding: 22,
    shadowColor: "#001c64",
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 4
  },
  walletHeroEyebrow: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2,
    textTransform: "uppercase"
  },
  walletHeroAmount: {
    color: theme.onPrimary,
    fontSize: 40,
    fontWeight: "800",
    letterSpacing: -0.8,
    marginTop: 6,
    marginBottom: 18
  },
  walletHeroActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  walletHeroPrimaryAction: {
    alignItems: "center",
    backgroundColor: theme.onPrimary,
    borderRadius: 999,
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 18
  },
  walletHeroPrimaryActionText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  walletHeroGhostAction: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 16
  },
  walletHeroGhostActionText: {
    color: theme.onPrimary,
    fontSize: 13,
    fontWeight: "700"
  },
  walletHeroFootnote: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 12,
    marginTop: 14
  },
  walletHeroEmpty: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 20,
    gap: 6,
    marginBottom: 18,
    padding: 22,
    shadowColor: "#001c64",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 1
  },
  walletHeroEmptyEyebrow: {
    color: theme.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2
  },
  walletHeroEmptyTitle: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.2
  },
  walletHeroEmptyBody: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20
  },
  trustExplainer: {
    gap: 8,
    marginBottom: 16,
    marginTop: 6
  },
  trustExplainerHeading: {
    color: theme.onSurface,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginBottom: 4
  },
  trustExplainerItem: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 14,
    shadowColor: "#001c64",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  },
  trustExplainerItemOpen: {
    shadowOpacity: 0.08
  },
  trustExplainerTrigger: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 14
  },
  trustExplainerTitle: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 14,
    fontWeight: "700"
  },
  trustExplainerChevron: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    color: theme.primary,
    fontSize: 18,
    fontWeight: "800",
    height: 26,
    lineHeight: 24,
    overflow: "hidden",
    paddingHorizontal: 8,
    textAlign: "center"
  },
  trustExplainerBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 20,
    paddingBottom: 16,
    paddingHorizontal: 16
  },
  reportsStatsRow: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 14
  },
  reportsStatCard: {
    flex: 1,
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 14,
    padding: 12,
    shadowColor: "#001c64",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  },
  reportsStatLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase"
  },
  reportsStatValue: {
    color: theme.onSurface,
    fontSize: 22,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginTop: 4
  },
  reportsCategoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  reportsCategoryCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    flexBasis: "48%",
    flexGrow: 1,
    gap: 4,
    minWidth: 130,
    padding: 12
  },
  reportsCategoryCardActive: {
    borderColor: theme.primary,
    borderWidth: 2,
    padding: 11
  },
  reportsCategoryIcon: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 10,
    height: 32,
    justifyContent: "center",
    marginBottom: 4,
    width: 32
  },
  reportsCategoryIconActive: {
    backgroundColor: theme.primaryContainer
  },
  reportsCategoryIconText: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: "800"
  },
  reportsCategoryTitle: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  reportsCategoryHint: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    lineHeight: 16
  },
  reportsHistoryHeading: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginBottom: 8,
    marginTop: 4
  },
  reportsHistoryCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 14,
    flexDirection: "row",
    gap: 12,
    marginBottom: 8,
    padding: 14,
    shadowColor: "#001c64",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  },
  reportsHistoryIcon: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 10,
    height: 36,
    justifyContent: "center",
    width: 36
  },
  reportsHistoryIconText: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: "800"
  },
  reportsHistoryHead: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
    marginBottom: 4
  },
  reportsHistoryTitle: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 13,
    fontWeight: "800"
  },
  reportsHistoryStatus: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4,
    textTransform: "uppercase"
  },
  reportsHistoryDescription: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17
  },
  reportsHistoryResolution: {
    backgroundColor: theme.primaryContainer,
    borderRadius: 10,
    marginTop: 8,
    padding: 10
  },
  reportsHistoryResolutionLabel: {
    color: theme.primary,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 2
  },
  reportsHistoryResolutionText: {
    color: theme.onSurface,
    fontSize: 12,
    lineHeight: 17
  },
  toolbarLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase"
  },
  toolbarName: {
    color: theme.onSurface,
    fontSize: 17,
    fontWeight: "800",
    marginTop: 4
  },
  toolbarAccountType: {
    color: theme.secondary,
    fontSize: 12,
    fontWeight: "900",
    marginTop: 4
  },
  mobileTabBar: {
    backgroundColor: theme.surfaceContainerLowest,
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    flexDirection: "row",
    paddingTop: 6,
    paddingBottom: 10,
    paddingHorizontal: 4,
    shadowColor: "#001c64",
    shadowOpacity: 0.06,
    shadowRadius: 12
  },
  mobileTabButton: {
    alignItems: "center",
    flex: 1,
    justifyContent: "center",
    gap: 2,
    paddingVertical: 6
  },
  mobileTabIcon: {
    color: theme.onSurfaceVariant,
    fontSize: 20,
    lineHeight: 22
  },
  mobileTabBadge: {
    alignItems: "center",
    borderRadius: 10,
    height: 30,
    justifyContent: "center",
    marginBottom: 2,
    width: 30
  },
  catBadge: {
    alignItems: "center",
    borderRadius: 10,
    height: 30,
    justifyContent: "center",
    width: 30
  },
  alertBanner: {
    backgroundColor: theme.warningContainer,
    borderLeftWidth: 4,
    borderRadius: 14,
    borderLeftColor: theme.warning,
    flexDirection: "row",
    gap: 12,
    marginBottom: 16,
    padding: 14
  },
  alertBannerIcon: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.55)",
    borderRadius: 8,
    height: 26,
    justifyContent: "center",
    width: 26
  },
  alertBannerTitle: {
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 2
  },
  alertBannerBody: {
    fontSize: 12,
    lineHeight: 17,
    opacity: 0.86
  },
  alertBannerAction: {
    alignSelf: "center",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  lendingSummaryStrip: {
    gap: 10,
    marginBottom: 14
  },
  lendingSummaryCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 16,
    flex: 1,
    padding: 14,
    shadowColor: "#001c64",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  },
  lendingSummaryFeature: {
    backgroundColor: theme.primary,
    shadowColor: "#001c64",
    shadowOpacity: 0.2,
    shadowRadius: 14
  },
  lendingSummaryRow: {
    flexDirection: "row",
    gap: 10
  },
  lendingSummaryEyebrow: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    marginBottom: 4
  },
  lendingSummaryEyebrowLight: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 4
  },
  lendingSummaryValue: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.4
  },
  lendingSummaryValueLight: {
    color: theme.onPrimary,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.6
  },
  lendingSummaryFootLight: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 12,
    marginTop: 4
  },
  lendingFilters: {
    marginBottom: 12,
    marginHorizontal: -20
  },
  lendingFiltersContent: {
    gap: 8,
    paddingHorizontal: 20
  },
  lendingFilterPill: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  lendingFilterPillActive: {
    backgroundColor: theme.surfaceContainerLowest,
    shadowColor: "#001c64",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1
  },
  lendingFilterPillText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  lendingFilterPillTextActive: {
    color: theme.primary,
    fontWeight: "800"
  },
  lendingCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 16,
    flexDirection: "row",
    marginBottom: 10,
    overflow: "hidden",
    shadowColor: "#001c64",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 10,
    elevation: 1
  },
  lendingCardStripe: {
    width: 4
  },
  lendingCardBody: {
    flex: 1,
    padding: 16
  },
  lendingCardHead: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12
  },
  lendingCardRolePill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  lendingRoleLender: {
    backgroundColor: theme.primaryContainer
  },
  lendingRoleBorrower: {
    backgroundColor: theme.surfaceContainer
  },
  lendingCardRoleText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5
  },
  lendingCardStatus: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5
  },
  lendingCardPrincipalLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5
  },
  lendingCardPrincipal: {
    color: theme.onSurface,
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.4,
    marginBottom: 12
  },
  lendingCardMeta: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 14
  },
  lendingCardMetaLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 2
  },
  lendingCardMetaValue: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  lendingCardProgressRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6
  },
  lendingCardProgressLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "700"
  },
  lendingCardTrack: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    height: 5,
    overflow: "hidden"
  },
  lendingCardFill: {
    borderRadius: 999,
    height: "100%"
  },
  lendingCardActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 14
  },
  lendingActionPrimary: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 999,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 16
  },
  lendingActionPrimaryText: {
    color: theme.onPrimary,
    fontSize: 13,
    fontWeight: "800"
  },
  lendingActionGhost: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 999,
    flex: 1,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 16
  },
  lendingActionGhostText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  lendingEmpty: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 16,
    borderStyle: "dashed",
    borderWidth: 1,
    marginBottom: 10,
    padding: 24
  },
  lendingEmptyIcon: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 14,
    height: 48,
    justifyContent: "center",
    marginBottom: 12,
    width: 48
  },
  lendingEmptyIconText: {
    color: theme.primary,
    fontSize: 22,
    fontWeight: "800"
  },
  lendingEmptyTitle: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 4
  },
  lendingEmptyBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 18,
    textAlign: "center"
  },
  tradeCreateMobileCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
    marginBottom: 16,
    padding: 18,
    shadowColor: "#001c64",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 1
  },
  tradeCreateKicker: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase"
  },
  tradeCreateTitle: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900",
    letterSpacing: -0.3
  },
  tradeCreateBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19
  },
  tradeSupplierBadge: {
    backgroundColor: theme.primary,
    borderRadius: 14,
    gap: 5,
    padding: 16
  },
  tradeSupplierBadgeKicker: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
    textTransform: "uppercase"
  },
  tradeSupplierBadgeTitle: {
    color: theme.onPrimary,
    fontSize: 17,
    fontWeight: "900"
  },
  tradeSupplierBadgeBody: {
    color: "rgba(255,255,255,0.84)",
    fontSize: 12,
    lineHeight: 17
  },
  tradeCreateFieldRow: {
    flexDirection: "row",
    gap: 10
  },
  tradeToggleCard: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 12
  },
  tradeToggleCardActive: {
    backgroundColor: theme.primaryContainer,
    borderColor: theme.primary
  },
  tradeToggleTitle: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "800"
  },
  tradeToggleBody: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    marginTop: 2
  },
  tradeToggleState: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: "900"
  },
  tradeRiskMobileCard: {
    backgroundColor: theme.warningContainer,
    borderRadius: 12,
    gap: 6,
    padding: 14
  },
  tradeRiskMobileTitle: {
    color: theme.onWarningContainer,
    fontSize: 15,
    fontWeight: "900"
  },
  tradeSuccessMobileCard: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.primaryContainer,
    borderRadius: 18,
    borderWidth: 1,
    gap: 10,
    marginBottom: 16,
    padding: 18,
    shadowColor: "#001c64",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 1
  },
  tradeSuccessMobileMark: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 999,
    height: 54,
    justifyContent: "center",
    width: 54
  },
  tradeSuccessMobileMarkText: {
    color: theme.onPrimary,
    fontSize: 26,
    fontWeight: "900"
  },
  tradeSuccessMobileGrid: {
    flexDirection: "row",
    gap: 10,
    width: "100%"
  },
  tradeSuccessMobileLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.5,
    textTransform: "uppercase"
  },
  tradeSuccessMobileValue: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900",
    marginTop: 4
  },
  tradeSuccessMobileButton: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 999,
    minHeight: 42,
    justifyContent: "center",
    paddingHorizontal: 18,
    width: "100%"
  },
  tradeSuccessMobileButtonText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "900"
  },
  tradeInvoiceMobileCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 18,
    borderWidth: 1,
    gap: 12,
    marginBottom: 16,
    padding: 18
  },
  tradeInvoicePreviewMobile: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    minHeight: 190,
    overflow: "hidden",
    padding: 18
  },
  tradeInvoicePaperMobile: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    marginTop: 26,
    padding: 18,
    transform: [{ rotate: "-3deg" }]
  },
  tradeInvoicePaperKicker: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  tradeInvoicePaperTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "900"
  },
  tradeInvoicePaperMeta: {
    color: theme.primary,
    fontSize: 20,
    fontWeight: "900"
  },
  tradeInvoiceBreakdownMobile: {
    backgroundColor: theme.primaryContainer,
    borderRadius: 12,
    gap: 6,
    padding: 14
  },
  tradeInvoiceAmountMobile: {
    color: theme.onPrimaryContainer,
    fontSize: 22,
    fontWeight: "900"
  },
  walletActionClose: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    height: 30,
    justifyContent: "center",
    width: 30
  },
  walletActionCloseText: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "800"
  },
  groupsCreateHero: {
    backgroundColor: theme.primary,
    borderRadius: 18,
    flexDirection: "row",
    gap: 14,
    marginBottom: 14,
    padding: 20,
    shadowColor: "#001c64",
    shadowOpacity: 0.2,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 18,
    elevation: 4
  },
  groupsCreateHeroDeco: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 16,
    height: 60,
    justifyContent: "center",
    width: 60
  },
  groupsCreateHeroDecoText: {
    color: theme.onPrimary,
    fontSize: 26,
    fontWeight: "800"
  },
  groupsCreateHeroEyebrow: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8
  },
  groupsCreateHeroTitle: {
    color: theme.onPrimary,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginTop: 4
  },
  groupsCreateHeroBody: {
    color: "rgba(255,255,255,0.88)",
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 12,
    marginTop: 4
  },
  groupsCreateHeroCta: {
    alignSelf: "flex-start",
    backgroundColor: theme.onPrimary,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8
  },
  groupsCreateHeroCtaText: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: "800"
  },
  groupsCreateOpenHead: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10
  },
  walletScreenHero: {
    backgroundColor: theme.primary,
    borderRadius: 24,
    marginBottom: 16,
    padding: 24,
    shadowColor: "#001c64",
    shadowOpacity: 0.22,
    shadowOffset: { width: 0, height: 10 },
    shadowRadius: 24,
    elevation: 6
  },
  walletScreenEyebrow: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.2
  },
  walletScreenAmount: {
    color: theme.onPrimary,
    fontSize: 42,
    fontWeight: "800",
    letterSpacing: -1.2,
    marginBottom: 18,
    marginTop: 6
  },
  walletScreenStats: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
    borderRadius: 14,
    flexDirection: "row",
    gap: 20,
    marginBottom: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignSelf: "flex-start"
  },
  walletScreenStatsLabel: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8
  },
  walletScreenStatsValue: {
    color: theme.onPrimary,
    fontSize: 15,
    fontWeight: "800",
    marginTop: 2
  },
  walletScreenStatsDivider: {
    backgroundColor: "rgba(255,255,255,0.22)",
    height: 28,
    width: 1
  },
  walletScreenActions: {
    flexDirection: "row",
    gap: 10
  },
  walletScreenActionPrimary: {
    alignItems: "center",
    backgroundColor: theme.onPrimary,
    borderRadius: 999,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 16
  },
  walletScreenActionPrimaryText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  walletScreenActionGhost: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.16)",
    borderRadius: 999,
    flex: 1,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 16
  },
  walletScreenActionGhostText: {
    color: theme.onPrimary,
    fontSize: 13,
    fontWeight: "800"
  },
  walletScreenActionIconPrimary: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 999,
    height: 22,
    justifyContent: "center",
    width: 22
  },
  walletScreenActionIconGhost: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.22)",
    borderRadius: 999,
    height: 22,
    justifyContent: "center",
    width: 22
  },
  walletScreenActionActive: {
    borderColor: "rgba(255,255,255,0.6)",
    borderWidth: 2
  },
  walletActionPanel: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 20,
    marginBottom: 18,
    padding: 20,
    shadowColor: "#001c64",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 2
  },
  walletActionHint: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12
  },
  walletAmountLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    marginBottom: 6
  },
  walletAmountInput: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14
  },
  walletAmountCurrency: {
    color: theme.onSurfaceVariant,
    fontSize: 22,
    fontWeight: "800"
  },
  walletAmountField: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 22,
    fontWeight: "800",
    paddingVertical: 12
  },
  walletQuickAmounts: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12
  },
  walletQuickAmountPill: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  walletQuickAmountText: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "700"
  },
  walletHistoryHeading: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "800",
    letterSpacing: -0.2,
    marginBottom: 10,
    marginTop: 8
  },
  walletHistoryRow: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 16,
    flexDirection: "row",
    gap: 12,
    marginBottom: 8,
    padding: 14,
    shadowColor: "#001c64",
    shadowOpacity: 0.04,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  },
  walletHistoryTitle: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "700"
  },
  walletHistoryMeta: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2
  },
  walletHistoryAmount: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "800"
  },
  walletHistoryAmountCredit: {
    color: theme.primary
  },
  notifBell: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    height: 40,
    justifyContent: "center",
    position: "relative",
    width: 40
  },
  notifBellIcon: {
    color: theme.onSurface,
    fontSize: 18
  },
  notifBellBadge: {
    alignItems: "center",
    backgroundColor: theme.danger,
    borderColor: theme.surfaceContainerLowest,
    borderRadius: 999,
    borderWidth: 2,
    height: 18,
    justifyContent: "center",
    minWidth: 18,
    paddingHorizontal: 4,
    position: "absolute",
    right: -2,
    top: -2
  },
  notifBellBadgeText: {
    color: theme.onPrimary,
    fontSize: 9,
    fontWeight: "800"
  },
  notifPanel: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 18,
    gap: 6,
    marginBottom: 12,
    padding: 10,
    shadowColor: "#001c64",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 4
  },
  notifPanelHead: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingTop: 4
  },
  notifPanelTitle: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "800",
    letterSpacing: -0.2
  },
  notifUnreadPill: {
    backgroundColor: theme.warningContainer,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  notifUnreadPillText: {
    color: theme.onWarningContainer,
    fontSize: 11,
    fontWeight: "800"
  },
  notifEmpty: {
    alignItems: "center",
    padding: 20
  },
  notifEmptyIcon: {
    fontSize: 32,
    marginBottom: 6
  },
  notifEmptyTitle: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 3
  },
  notifEmptyBody: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    textAlign: "center"
  },
  notifRow: {
    alignItems: "flex-start",
    borderRadius: 12,
    flexDirection: "row",
    gap: 10,
    padding: 10
  },
  notifRowUnread: {
    backgroundColor: theme.surfaceContainerLow
  },
  notifRowTitle: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  notifRowBody: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2
  },
  notifRowTime: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    marginTop: 4
  },
  notifRowDot: {
    backgroundColor: theme.danger,
    borderRadius: 4,
    height: 8,
    marginTop: 6,
    width: 8
  },
  settingsMetaRow: {
    flexDirection: "row",
    gap: 12
  },
  settingsMetaLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    marginBottom: 2
  },
  settingsMetaValue: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  settingsToggleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingVertical: 6
  },
  settingsToggleLabel: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "700"
  },
  settingsToggleHint: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 1
  },
  settingsSwitch: {
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 999,
    height: 28,
    padding: 3,
    width: 48
  },
  settingsSwitchOn: {
    backgroundColor: theme.primary
  },
  settingsSwitchThumb: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 999,
    height: 22,
    width: 22
  },
  settingsSwitchThumbOn: {
    alignSelf: "flex-end"
  },
  settingsSignOut: {
    alignItems: "center",
    backgroundColor: theme.dangerContainer,
    borderRadius: 999,
    marginBottom: 16,
    minHeight: 48,
    justifyContent: "center"
  },
  settingsSignOutText: {
    color: theme.onDangerContainer,
    fontSize: 14,
    fontWeight: "800"
  },
  settingsLinkRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    paddingVertical: 10
  },
  settingsLinkIcon: {
    fontSize: 18,
    width: 26,
    textAlign: "center"
  },
  settingsLinkChevron: {
    color: theme.onSurfaceVariant,
    fontSize: 22,
    fontWeight: "800"
  },
  supportReportLink: {
    marginBottom: 12,
    marginTop: 2
  },
  supportReportLinkText: {
    color: theme.primary,
    fontSize: 14,
    fontWeight: "800"
  },
  invoiceScanCard: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 16,
    borderStyle: "dashed",
    borderWidth: 2,
    gap: 4,
    marginBottom: 14,
    paddingHorizontal: 20,
    paddingVertical: 28
  },
  invoiceScanIcon: {
    fontSize: 32
  },
  invoiceScanTitle: {
    color: theme.onSurface,
    fontSize: 16,
    fontWeight: "800"
  },
  invoiceScanHint: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    textAlign: "center"
  },
  invoiceItemRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginBottom: 8
  },
  invoiceAmountInput: {
    width: 110
  },
  invoiceItemRemove: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 8,
    height: 36,
    justifyContent: "center",
    width: 36
  },
  invoiceItemRemoveText: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "800"
  },
  invoiceAddItem: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 8,
    marginTop: 2
  },
  invoiceDoc: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 18,
    marginBottom: 16,
    padding: 20,
    shadowColor: "#001c64",
    shadowOpacity: 0.1,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 3
  },
  invoiceDocHead: {
    alignItems: "flex-start",
    flexDirection: "row",
    marginBottom: 16
  },
  invoiceDocBrand: {
    color: theme.onSurface,
    fontSize: 18,
    fontWeight: "800",
    letterSpacing: -0.3
  },
  invoiceDocSub: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2
  },
  invoiceDocBadge: {
    backgroundColor: theme.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5
  },
  invoiceDocBadgeText: {
    color: theme.onPrimary,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 1
  },
  invoiceDocMeta: {
    borderColor: theme.outlineVariant,
    borderBottomWidth: 1,
    borderTopWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 14,
    paddingVertical: 12
  },
  invoiceDocMetaLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 3
  },
  invoiceDocMetaValue: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "700"
  },
  invoiceDocMetaSmall: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    marginTop: 1
  },
  invoiceDocItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8
  },
  invoiceDocItemDesc: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 14
  },
  invoiceDocItemAmount: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "700"
  },
  invoiceDocTotal: {
    alignItems: "center",
    borderColor: theme.onSurface,
    borderTopWidth: 2,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 6,
    paddingTop: 12
  },
  invoiceDocTotalLabel: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 0.4
  },
  invoiceDocTotalValue: {
    color: theme.onSurface,
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.4
  },
  invoiceDocNote: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontStyle: "italic",
    marginTop: 14
  },
  invoiceSendButton: {
    alignItems: "center",
    backgroundColor: "#1f8a3f",
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 20
  },
  invoiceSendButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800"
  },
  invoiceSendHint: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 8,
    textAlign: "center"
  },
  invoiceTypeToggle: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    flexDirection: "row",
    marginBottom: 14,
    padding: 4
  },
  invoiceTypePill: {
    alignItems: "center",
    borderRadius: 999,
    flex: 1,
    paddingVertical: 9
  },
  invoiceTypePillActive: {
    backgroundColor: theme.surfaceContainerLowest,
    shadowColor: "#001c64",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1
  },
  invoiceTypePillText: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "700"
  },
  invoiceTypePillTextActive: {
    color: theme.primary,
    fontWeight: "800"
  },
  invoiceCapturePreview: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 16,
    marginBottom: 14,
    padding: 12,
    shadowColor: "#001c64",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 8,
    elevation: 1
  },
  invoiceCaptureImage: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 12,
    height: 200,
    marginBottom: 10,
    width: "100%"
  },
  invoiceCaptureActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 12
  },
  invoiceCaptureAction: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 999,
    flex: 1,
    paddingVertical: 10
  },
  invoiceCaptureActionText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  invoiceScanPrimary: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 999,
    flex: 2,
    justifyContent: "center",
    paddingVertical: 12
  },
  invoiceScanPrimaryText: {
    color: theme.onPrimary,
    fontSize: 14,
    fontWeight: "800"
  },
  invoiceScanSecondary: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 999,
    flex: 1,
    justifyContent: "center",
    paddingVertical: 12
  },
  invoiceScanSecondaryText: {
    color: theme.primary,
    fontSize: 14,
    fontWeight: "800"
  },
  invoicePartialCard: {
    backgroundColor: theme.warningContainer,
    borderRadius: 16,
    marginBottom: 14,
    padding: 16
  },
  invoicePartialTitle: {
    color: theme.onWarningContainer,
    fontSize: 14,
    fontWeight: "800",
    marginBottom: 4
  },
  invoicePartialBody: {
    color: theme.onWarningContainer,
    fontSize: 13,
    lineHeight: 18,
    marginBottom: 12
  },
  invoicePartialButton: {
    alignItems: "center",
    backgroundColor: theme.warning,
    borderRadius: 999,
    paddingVertical: 12
  },
  invoicePartialButtonText: {
    color: theme.onWarning,
    fontSize: 13,
    fontWeight: "800"
  },
  invoiceSecondarySend: {
    alignItems: "center",
    paddingVertical: 10
  },
  invoiceSecondarySendText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  groupReqChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  groupReqChip: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  groupReqChipRequired: {
    backgroundColor: theme.warningContainer
  },
  groupReqChipDone: {
    backgroundColor: theme.successContainer
  },
  groupReqChipText: {
    fontSize: 12,
    fontWeight: "800"
  },
  groupDetailMetaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12
  },
  groupDetailMetaCell: {
    flexBasis: "45%",
    flexGrow: 1
  },
  mobileTabText: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800"
  },
  mobileTabTextActive: {
    color: theme.primary
  },
  mobileHamburger: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 999,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  mobileHamburgerIcon: {
    color: theme.onSurface,
    fontSize: 22,
    fontWeight: "900",
    lineHeight: 22
  },
  mobileOverflowMenu: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
    marginBottom: 10,
    padding: 12
  },
  mobileOverflowTitle: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900",
    marginBottom: 2,
    textTransform: "uppercase"
  },
  mobileOverflowItem: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    minHeight: 44,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  mobileOverflowItemActive: {
    backgroundColor: theme.primaryContainer
  },
  mobileOverflowIcon: {
    fontSize: 18,
    width: 24,
    textAlign: "center"
  },
  mobileOverflowText: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "800"
  },
  dashboardSummaryCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 8,
    gap: 16,
    marginBottom: 16,
    padding: 18
  },
  dashboardSummaryHeader: {
    flexDirection: "row",
    gap: 14,
    justifyContent: "space-between"
  },
  dashboardSummaryEyebrow: {
    color: theme.secondary,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
    textTransform: "uppercase"
  },
  dashboardSummaryTitle: {
    color: theme.onSurface,
    fontSize: 26,
    fontWeight: "800",
    lineHeight: 32
  },
  dashboardSummaryBody: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8
  },
  dashboardScorePill: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderColor: theme.primary,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 76,
    padding: 10
  },
  dashboardScoreLabel: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 11,
    fontWeight: "800"
  },
  dashboardScoreValue: {
    color: theme.onPrimary,
    fontSize: 28,
    fontWeight: "900"
  },
  dashboardActionGrid: {
    flexDirection: "row",
    gap: 8
  },
  dashboardActionPrimary: {
    alignItems: "center",
    backgroundColor: theme.secondary,
    borderRadius: 8,
    flex: 1,
    justifyContent: "center",
    minHeight: 56,
    padding: 10
  },
  dashboardAction: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 56,
    padding: 10
  },
  dashboardActionText: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800"
  },
  dashboardActionPrimaryText: {
    color: theme.onSecondary,
    fontSize: 12,
    fontWeight: "900"
  },
  dashboardActionValue: {
    color: theme.primary,
    fontSize: 15,
    fontWeight: "900",
    marginTop: 2
  },
  dashboardSplit: {
    flexDirection: "row",
    gap: 10
  },
  dashboardMiniPanel: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 8,
    flex: 1,
    gap: 4,
    padding: 12
  },
  dashboardPanelValue: {
    color: theme.primary,
    fontSize: 26,
    fontWeight: "900"
  },
  accountTypeCarousel: {
    marginBottom: 12,
    marginHorizontal: -20
  },
  accountTypeCardWrap: {
    paddingHorizontal: 8
  },
  accountTypeCard: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 20,
    borderWidth: 1,
    gap: 12,
    minHeight: 220,
    justifyContent: "center",
    padding: 24,
    shadowColor: "#001c64",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 14,
    elevation: 2
  },
  accountTypeCardActive: {
    borderColor: theme.primary,
    borderWidth: 2
  },
  accountTypeIcon: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    height: 56,
    justifyContent: "center",
    width: 56
  },
  accountTypeIconActive: {
    backgroundColor: theme.primaryContainer
  },
  accountTypeIconText: {
    color: theme.primary,
    fontSize: 22,
    fontWeight: "800"
  },
  accountTypeTitle: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: -0.2
  },
  accountTypeDescription: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19,
    textAlign: "center"
  },
  accountTypeDots: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    marginBottom: 16,
    marginTop: 6
  },
  accountTypeDot: {
    backgroundColor: theme.outlineVariant,
    borderRadius: 999,
    height: 8,
    width: 8
  },
  accountTypeDotActive: {
    backgroundColor: theme.primary,
    width: 24
  },
  businessDashboard: {
    gap: 16,
    marginBottom: 16
  },
  businessAlert: {
    alignItems: "center",
    backgroundColor: theme.tertiaryContainer,
    borderRadius: 8,
    flexDirection: "row",
    gap: 10,
    padding: 14
  },
  businessAlertIcon: {
    color: theme.onTertiaryContainer,
    fontSize: 20,
    fontWeight: "900"
  },
  businessAlertCopy: {
    flex: 1
  },
  businessAlertTitle: {
    color: theme.onTertiaryContainer,
    fontSize: 13,
    fontWeight: "900"
  },
  businessAlertBody: {
    color: theme.onTertiaryContainer,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 2
  },
  businessAlertButton: {
    backgroundColor: theme.primary,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  businessAlertButtonText: {
    color: theme.onPrimary,
    fontSize: 11,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  businessMetricCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderLeftColor: theme.primary,
    borderLeftWidth: 3,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 16
  },
  businessMetricRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  businessMetricValue: {
    color: theme.onSurface,
    fontSize: 28,
    fontWeight: "900"
  },
  businessGain: {
    backgroundColor: "#d8f6e3",
    borderRadius: 6,
    color: "#08753f",
    fontSize: 11,
    fontWeight: "900",
    paddingHorizontal: 8,
    paddingVertical: 5
  },
  businessBars: {
    alignItems: "flex-end",
    flexDirection: "row",
    gap: 4,
    minHeight: 92
  },
  businessBar: {
    backgroundColor: theme.surfaceContainerHigh,
    flex: 1
  },
  businessMetricGrid: {
    flexDirection: "row",
    gap: 12
  },
  businessMetricSmall: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    gap: 10,
    padding: 14
  },
  businessChip: {
    alignSelf: "flex-start",
    backgroundColor: theme.secondaryContainer,
    borderRadius: 999,
    color: theme.onSecondaryContainer,
    fontSize: 10,
    fontWeight: "900",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 4,
    textTransform: "uppercase"
  },
  sectionTitle: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900"
  },
  textButton: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: "900"
  },
  businessSearchButton: {
    alignItems: "center",
    backgroundColor: theme.secondaryContainer,
    borderRadius: 8,
    minHeight: 48,
    justifyContent: "center"
  },
  businessSearchButtonText: {
    color: theme.onSecondaryContainer,
    fontWeight: "900"
  },
  growthToolkit: {
    backgroundColor: theme.primary,
    borderRadius: 8,
    gap: 16,
    padding: 22
  },
  growthTitle: {
    color: theme.onPrimary,
    fontSize: 26,
    fontWeight: "900",
    lineHeight: 31
  },
  growthBody: {
    color: "rgba(255,255,255,0.72)",
    fontSize: 14,
    lineHeight: 21
  },
  growthLevelCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 8,
    gap: 10,
    padding: 16
  },
  uploadPanel: {
    alignItems: "center",
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderStyle: "dashed",
    borderWidth: 1,
    gap: 8,
    padding: 24
  },
  uploadIcon: {
    color: theme.secondary,
    fontSize: 28,
    fontWeight: "900"
  },
  verificationScoreRing: {
    alignItems: "center",
    borderColor: theme.primary,
    borderRadius: 80,
    borderWidth: 8,
    height: 150,
    justifyContent: "center",
    width: 150,
    alignSelf: "center"
  },
  receiptPanel: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.secondary,
    borderRadius: 8,
    borderWidth: 1,
    gap: 14,
    padding: 18
  },
  receiptStatus: {
    color: "#08753f",
    fontSize: 16,
    fontWeight: "900"
  },
  receiptBoost: {
    borderColor: "rgba(255,255,255,0.26)",
    borderRadius: 8,
    borderWidth: 1,
    color: theme.onPrimary,
    fontSize: 22,
    fontWeight: "900",
    padding: 14
  },
  card: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 16,
    gap: 14,
    marginBottom: 16,
    padding: 18,
    shadowColor: "#001c64",
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 10,
    elevation: 1
  },
  scoreCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 20,
    gap: 14,
    marginBottom: 16,
    padding: 22,
    shadowColor: "#001c64",
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 14,
    elevation: 2
  },
  governanceProposal: {
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    padding: 12
  },
  governanceVoteRow: {
    flexDirection: "row",
    gap: 10
  },
  transactionList: {
    gap: 8
  },
  transactionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    padding: 10
  },
  transactionIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center"
  },
  transactionIconCredit: {
    backgroundColor: theme.secondaryContainer
  },
  transactionIconDebit: {
    backgroundColor: theme.surfaceContainer
  },
  transactionIconText: {
    fontWeight: "900",
    color: theme.secondary
  },
  transactionDetails: {
    flex: 1,
    gap: 2
  },
  transactionTitle: {
    fontWeight: "700",
    fontSize: 13,
    color: theme.onSurface
  },
  transactionMeta: {
    fontSize: 11,
    color: theme.onSurfaceVariant
  },
  transactionAmountColumn: {
    alignItems: "flex-end",
    gap: 4
  },
  transactionAmountCredit: {
    fontWeight: "700",
    fontSize: 13,
    color: theme.secondary
  },
  transactionAmountDebit: {
    fontWeight: "700",
    fontSize: 13,
    color: theme.onSurface
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase",
    color: theme.onSurfaceVariant
  },
  cardHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  cardKicker: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6,
    textTransform: "uppercase"
  },
  cardTitle: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "800"
  },
  scoreValue: {
    color: theme.onSurface,
    fontSize: 44,
    fontWeight: "900"
  },
  confidencePill: {
    backgroundColor: theme.primaryContainer,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7
  },
  confidenceText: {
    color: theme.onPrimaryContainer,
    fontSize: 12,
    fontWeight: "900"
  },
  trustHero: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 8
  },
  trustTierBadgeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start"
  },
  trustTierDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: theme.tertiary
  },
  trustTierLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  trustGaugeCircle: {
    width: 140,
    height: 140,
    borderRadius: 70,
    borderWidth: 8,
    borderColor: theme.surfaceContainer,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8
  },
  trustGaugeValue: {
    color: theme.primary,
    fontSize: 40,
    fontWeight: "900"
  },
  trustGaugeUnit: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  trustGaugeCaption: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 1
  },
  trustBreakdownCard: {
    backgroundColor: theme.primary,
    borderRadius: 12,
    padding: 16,
    gap: 12
  },
  trustBreakdownTitle: {
    color: theme.onPrimary,
    fontSize: 16,
    fontWeight: "800"
  },
  trustBreakdownGrid: {
    flexDirection: "row",
    gap: 12
  },
  trustBreakdownItem: {
    flex: 1,
    gap: 6
  },
  trustBreakdownLabel: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase"
  },
  trustBreakdownValue: {
    color: theme.onPrimary,
    fontSize: 18,
    fontWeight: "800"
  },
  trustBreakdownTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(255,255,255,0.2)",
    overflow: "hidden"
  },
  trustBreakdownFill: {
    height: "100%",
    backgroundColor: theme.tertiaryContainer
  },
  privacyCard: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: theme.surfaceContainer,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
    padding: 12
  },
  privacyIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: theme.secondaryContainer,
    alignItems: "center",
    justifyContent: "center"
  },
  privacyIconText: {
    color: theme.onSecondaryContainer,
    fontWeight: "900",
    fontSize: 14
  },
  privacyTextBlock: {
    flex: 1,
    gap: 2
  },
  privacyTitle: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  privacyBody: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17
  },
  verificationFrameworkTitle: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: "800",
    marginTop: 4
  },
  verificationGrid: {
    gap: 8
  },
  verificationTierCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 4
  },
  verificationTierCardActive: {
    borderColor: theme.primary,
    borderWidth: 2
  },
  verificationTierCardLocked: {
    backgroundColor: theme.surfaceContainerLow,
    borderStyle: "dashed",
    opacity: 0.7
  },
  verificationTierLevel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    textTransform: "uppercase"
  },
  verificationTierName: {
    color: theme.primary,
    fontSize: 15,
    fontWeight: "800"
  },
  verificationTierNameLocked: {
    color: theme.outline
  },
  verificationTierDescription: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 16
  },
  verificationTierStatus: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800",
    marginTop: 4
  },
  verificationTierStatusCompleted: {
    color: theme.onPrimaryContainer
  },
  verificationTierStatusLocked: {
    color: theme.outline,
    fontStyle: "italic"
  },
  metricGrid: {
    flexDirection: "row",
    gap: 8
  },
  metric: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flex: 1,
    minHeight: 64,
    padding: 10
  },
  metricLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800",
    marginBottom: 6,
    textTransform: "uppercase"
  },
  metricValue: {
    color: theme.onSurface,
    fontSize: 18,
    fontWeight: "900"
  },
  eventStrip: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  eventPill: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  eventType: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "800"
  },
  eventPoints: {
    color: theme.secondary,
    fontSize: 12,
    fontWeight: "900"
  },
  notificationList: {
    gap: 10
  },
  notificationRow: {
    alignItems: "flex-start",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    padding: 12
  },
  notificationRowActive: {
    borderColor: theme.secondary,
    backgroundColor: theme.secondaryContainer
  },
  notificationDetail: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.secondary,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 14
  },
  deliveryList: {
    gap: 8
  },
  notificationText: {
    flex: 1,
    gap: 4
  },
  notificationTitle: {
    color: theme.onSurface,
    fontWeight: "900"
  },
  preferenceGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  preferenceButton: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    minWidth: 96,
    padding: 12
  },
  preferenceButtonActive: {
    borderColor: theme.secondary,
    backgroundColor: theme.secondaryContainer
  },
  preferenceButtonText: {
    color: theme.onSurface,
    fontWeight: "900",
    marginBottom: 4
  },
  preferenceButtonTextActive: {
    color: theme.onSecondaryContainer
  },
  groupList: {
    gap: 10
  },
  groupFilterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  groupFilterChip: {
    backgroundColor: theme.surfaceContainer,
    borderColor: theme.outlineVariant,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  groupFilterChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary
  },
  groupFilterChipText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "800"
  },
  groupFilterChipTextActive: {
    color: theme.onPrimary
  },
  groupSearchField: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginBottom: 12,
    paddingHorizontal: 14
  },
  groupSearchIcon: {
    color: theme.onSurfaceVariant,
    fontSize: 18
  },
  groupSearchInput: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 15,
    paddingVertical: 12
  },
  groupFilterLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.8,
    marginBottom: 6,
    marginTop: 4
  },
  groupFilterTray: {
    marginBottom: 10,
    marginHorizontal: -20
  },
  groupFilterTrayContent: {
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    flexDirection: "row",
    gap: 4,
    marginHorizontal: 20,
    padding: 4
  },
  groupSegPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6
  },
  groupSegPillActive: {
    backgroundColor: theme.surfaceContainerLowest,
    shadowColor: "#001c64",
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 1
  },
  groupSegPillText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  groupSegPillTextActive: {
    color: theme.primary,
    fontWeight: "800"
  },
  groupButton: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    padding: 12
  },
  groupButtonActive: {
    borderColor: theme.secondary,
    backgroundColor: theme.secondaryContainer
  },
  groupMarketCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    overflow: "hidden",
    padding: 14
  },
  groupMarketAccent: {
    backgroundColor: theme.outlineVariant,
    height: 5,
    marginHorizontal: -14,
    marginTop: -14
  },
  groupMarketAccentGreen: {
    backgroundColor: theme.primary
  },
  groupMarketAccentGold: {
    backgroundColor: theme.tertiaryContainer
  },
  groupMarketHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  groupPoolLabel: {
    color: theme.tertiary,
    fontSize: 10,
    fontWeight: "900",
    textTransform: "uppercase"
  },
  groupMarketIcon: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 8,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  groupMarketIconText: {
    color: theme.primary,
    fontWeight: "900"
  },
  groupMarketStat: {
    borderBottomColor: theme.surfaceContainer,
    borderBottomWidth: 1,
    gap: 4,
    paddingBottom: 8
  },
  groupRequirementBadge: {
    alignSelf: "flex-start",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  groupRequirementText: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800"
  },
  groupMarketAction: {
    backgroundColor: theme.primary,
    borderRadius: 8,
    color: theme.onPrimary,
    fontWeight: "900",
    overflow: "hidden",
    padding: 12,
    textAlign: "center"
  },
  groupText: {
    flex: 1,
    gap: 4
  },
  groupName: {
    color: theme.onSurface,
    fontWeight: "900"
  },
  groupMeta: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "800"
  },
  groupAmount: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900"
  },
  groupDetailPanel: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 12
  },
  readinessPanel: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    padding: 12
  },
  cycleCard: {
    gap: 12
  },
  cycleTitle: {
    color: theme.onSurface,
    fontSize: 19,
    fontWeight: "900"
  },
  progressValue: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900"
  },
  progressTrack: {
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 999,
    height: 9,
    overflow: "hidden"
  },
  progressFill: {
    backgroundColor: theme.secondary,
    height: 9
  },
  paymentReceipt: {
    backgroundColor: theme.secondaryContainer,
    borderColor: theme.secondary,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    padding: 12
  },
  field: {
    flex: 1,
    gap: 8
  },
  formGrid: {
    flexDirection: "row",
    gap: 10
  },
  segmentedControl: {
    backgroundColor: theme.surfaceContainer,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    padding: 4
  },
  categoryChipsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  categoryChip: {
    borderColor: theme.outlineVariant,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  categoryChipActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary
  },
  categoryChipText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  categoryChipTextActive: {
    color: "#ffffff"
  },
  segmentedButton: {
    alignItems: "center",
    borderRadius: 6,
    flex: 1,
    minHeight: 38,
    justifyContent: "center",
    paddingHorizontal: 8
  },
  segmentedButtonActive: {
    backgroundColor: theme.secondary
  },
  segmentedButtonText: {
    color: theme.onSurfaceVariant,
    fontWeight: "900"
  },
  segmentedButtonTextActive: {
    color: "#ffffff"
  },
  verificationSummary: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 8,
    borderWidth: 1,
    gap: 8,
    padding: 12
  },
  label: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.3
  },
  input: {
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 14,
    color: theme.onSurface,
    fontSize: 16,
    minHeight: 52,
    paddingHorizontal: 16
  },
  passwordFieldRow: {
    position: "relative"
  },
  passwordInput: {
    paddingRight: 64
  },
  dateFieldTrigger: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 14,
    flexDirection: "row",
    justifyContent: "space-between",
    minHeight: 52,
    paddingHorizontal: 16
  },
  dateFieldValue: {
    color: theme.onSurface,
    fontSize: 16
  },
  dateFieldPlaceholder: {
    color: theme.outline,
    fontSize: 16
  },
  dateFieldIcon: {
    fontSize: 18
  },
  dateModalBackdrop: {
    alignItems: "center",
    backgroundColor: "rgba(11,31,51,0.45)",
    flex: 1,
    justifyContent: "center",
    padding: 24
  },
  dateModalCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 20,
    padding: 18,
    width: "100%",
    maxWidth: 360,
    shadowColor: "#001c64",
    shadowOpacity: 0.24,
    shadowOffset: { width: 0, height: 12 },
    shadowRadius: 28,
    elevation: 8
  },
  dateModalHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12
  },
  dateModalTitle: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 15,
    fontWeight: "800",
    textAlign: "center"
  },
  dateNavButton: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 999,
    height: 32,
    justifyContent: "center",
    width: 32
  },
  dateNavText: {
    color: theme.primary,
    fontSize: 16,
    fontWeight: "800"
  },
  dateWeekRow: {
    flexDirection: "row",
    marginBottom: 6
  },
  dateWeekLabel: {
    color: theme.onSurfaceVariant,
    flex: 1,
    fontSize: 11,
    fontWeight: "800",
    textAlign: "center"
  },
  dateGrid: {
    flexDirection: "row",
    flexWrap: "wrap"
  },
  dateCell: {
    alignItems: "center",
    aspectRatio: 1,
    justifyContent: "center",
    width: `${100 / 7}%`
  },
  dateCellSelected: {
    backgroundColor: theme.primary,
    borderRadius: 999
  },
  dateCellText: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "600"
  },
  dateCellTextSelected: {
    color: theme.onPrimary,
    fontWeight: "800"
  },
  dateCellDisabled: {
    color: theme.outlineVariant
  },
  dateCellToday: {
    color: theme.primary,
    fontWeight: "800"
  },
  dateModalFooter: {
    flexDirection: "row",
    gap: 8,
    justifyContent: "flex-end",
    marginTop: 12
  },
  dateFooterButton: {
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8
  },
  dateFooterButtonText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  passwordToggle: {
    position: "absolute",
    right: 4,
    top: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10
  },
  passwordToggleText: {
    color: theme.secondary,
    fontSize: 13,
    fontWeight: "800"
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 24
  },
  primaryButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800",
    letterSpacing: 0.2
  },
  secondaryButton: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 999,
    justifyContent: "center",
    minHeight: 40,
    paddingHorizontal: 16
  },
  secondaryButtonText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  buttonDisabled: {
    opacity: 0.64
  },
  statusRow: {
    alignItems: "center",
    borderTopColor: theme.surfaceContainer,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 14,
    justifyContent: "space-between",
    paddingTop: 12
  },
  rowLabel: {
    color: theme.onSurfaceVariant,
    fontWeight: "800"
  },
  statusValue: {
    color: theme.onSurface,
    flexShrink: 1,
    fontWeight: "900",
    textAlign: "right"
  },
  emptyText: {
    color: theme.onSurfaceVariant,
    lineHeight: 22
  },
  message: {
    color: "#a33a2b",
    fontWeight: "800",
    lineHeight: 22,
    marginTop: 2
  },
  // Choice buttons
  invoiceChoiceButton: {
    margin: 12,
    padding: 16,
    borderRadius: 12,
    backgroundColor: theme.surfaceContainer,
    borderWidth: 1,
    borderColor: theme.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  invoiceChoiceIcon: {
    fontSize: 32,
  },
  invoiceChoiceTitle: {
    fontSize: 15,
    fontWeight: "600",
    color: theme.onSurface,
    marginBottom: 4,
  },
  invoiceChoiceHint: {
    fontSize: 12,
    color: theme.onSurfaceVariant,
  },
  invoiceChoiceArrow: {
    fontSize: 18,
    color: theme.primary,
  },
  // Balance display
  invoiceBalanceDisplay: {
    marginTop: 12,
    padding: 12,
    borderRadius: 8,
    backgroundColor: theme.primaryContainer,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  invoiceBalanceLabel: {
    fontSize: 14,
    color: theme.onPrimaryContainer,
    fontWeight: "500",
  },
  invoiceBalanceAmount: {
    fontSize: 18,
    fontWeight: "700",
    color: theme.primary,
  },
  // Customer row (from before)
  invoiceCustomerRow: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.outlineVariant,
    flexDirection: "row",
    alignItems: "center",
  },
  invoiceCustomerName: {
    fontSize: 16,
    fontWeight: "600",
    color: theme.onSurface,
  },
  invoiceCustomerPhone: {
    fontSize: 13,
    color: theme.onSurfaceVariant,
    marginTop: 2,
  },
  invoiceCustomerArrow: {
    fontSize: 18,
    color: theme.primary,
    marginLeft: 12,
  },
  invoiceNewButton: {
    margin: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: theme.primary,
    alignItems: "center",
  },
  invoiceNewButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.primary,
  },
  invoiceActionRow: {
    flexDirection: "row",
    gap: 12,
    marginTop: 16,
  },
  invoiceActionButton: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: theme.primary,
    alignItems: "center",
  },
  invoiceActionButtonText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.onPrimary,
  },
  invoiceActionSecondary: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: theme.outline,
    alignItems: "center",
  },
  invoiceActionSecondaryText: {
    fontSize: 14,
    fontWeight: "600",
    color: theme.onSurface,
  },
  invoiceCancelLink: {
    fontSize: 13,
    color: theme.primary,
    textDecorationLine: "underline",
    textAlign: "center",
  },
  // OCR extraction UI
  ocrExtractingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 100,
  },
  ocrExtractingText: {
    marginTop: 16,
    fontSize: 14,
    color: "#ffffff",
    fontWeight: "600",
  },
  ocrConfidenceBadge: {
    marginTop: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignItems: "center",
  },
  ocrConfidenceHigh: {
    backgroundColor: theme.successContainer,
  },
  ocrConfidenceMedium: {
    backgroundColor: theme.warningContainer,
  },
  ocrConfidenceLow: {
    backgroundColor: theme.infoContainer,
  },
  ocrConfidenceText: {
    fontSize: 12,
    fontWeight: "600",
    color: theme.onSurface,
  },
});
