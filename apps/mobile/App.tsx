import { StatusBar } from "expo-status-bar";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSafeAreaInsets, SafeAreaProvider } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import {
  ActivityIndicator,
  Alert,
  Clipboard,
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
  BusinessCatalogListResponse,
  CatalogImportResponse,
  ContributionFrequency,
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
  P2PAgreementDetailResponse,
  P2PAgreementType,
  P2PAgreementsMineListResponse,
  P2PPaymentMethod,
  P2PRepaymentSummary,
  P2PSchedulePeriod,
  P2PScheduleFrequency,
  TradeCreditAgreementsMineListResponse,
  BusinessProfileResponse,
  CustomersListResponse,
  DocumentsListResponse,
  PublicBusinessDocument,
  RecordDocumentResponse,
  PublicBusinessCustomer,
  PublicBusinessCatalogItem,
  SaveCustomerResponse,
  TradeCreditAgreementActionResponse,
  TradeCreditAgreementCreateResponse,
  PublicP2PAgreement,
  PublicTradeCreditAgreement,
  CooperativeResponse,
  CooperativesListResponse,
  CyclesListResponse,
  GovernanceProposalResponse,
  GovernanceProposalsListResponse,
  GovernanceProposalType,
  GroupDetailResponse,
  GroupInvitationResponse,
  GroupJoinConsentResponse,
  GroupJoinRequestResponse,
  GroupJoinResponse,
  GroupsListResponse,
  LoginResponse,
  NotificationPreferenceResponse,
  NotificationReadResponse,
  NotificationsListResponse,
  PublicContributionCycle,
  PublicGovernanceProposal,
  PublicGroup,
  PublicGroupMember,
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
  UserRole,
  TrustSearchResponse,
  PublicTrustProfileResponse
} from "@assist/shared";
import {
  AGREEMENT_TYPES,
  FREQUENCY_LABELS,
  PERIOD_NOUNS,
  atsEventLabel,
  atsEventPoints,
  uiSpecFor
} from "@assist/shared";
import {
  MobileOverflowMenu,
  MobileTabBar,
  catBadgeStyle,
  mobileOverflowFor,
  mobileTabsForRole,
  type CatTone,
  type MobileTabAction,
  type MobileTab,
  type MobileTabDef
} from "./src/navigation";
import { groupBusinessDocuments } from "./src/document-groups";
import { WalletScreen as ExtractedWalletScreen } from "./src/screens/wallet-screen";
import { AccountScreen } from "./src/screens/utility-screens";
import { VerificationChecklist } from "./src/screens/trust-checklist";
import { PublicTrustProfileScreen, type PublicTrustProfile } from "./src/screens/public-trust-profile-screen";
import { TrustSearchScreen } from "./src/screens/trust-search-screen";
import { BankLinkCard, DebtorsScreen, groupIntoDebtors } from "./src/screens/debtors-screen";
import { CustomersScreen } from "./src/screens/customers-screen";
import {
  BranchesScreen,
  type MobileActivityEvent,
  type MobileBranch,
  type MobileBranchApproval,
  type MobileBusinessReport,
  type MobileStaff
} from "./src/screens/branches-screen";
import { DocumentsScreen } from "./src/screens/documents-screen";
import { nativePage, nativeShadow, theme } from "./src/theme";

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
  | "groupInvite"
  | "groupProposal"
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

function deriveWebBaseUrl(apiUrl: string): string {
  // PRODUCTION SWITCH: set EXPO_PUBLIC_WEB_URL=https://assist.africa to point
  // every shareable link (agreement PDF preview + buyer accept page) at the live
  // site. New regional domains need only this env var + DNS — no code change.
  const explicitWebUrl = process.env.EXPO_PUBLIC_WEB_URL;
  if (explicitWebUrl) {
    return explicitWebUrl.replace(/\/$/, "");
  }

  // LOCAL DEV: the web app runs on :3001 on the same LAN as the API (:3007),
  // so links open on the phone via the machine's network IP (e.g.
  // http://192.168.100.4:3001/agreements/<id>/pdf).
  return apiUrl
    .replace(/\/api\/?$/, "")
    .replace(/:3007(?=\/|$)/, ":3001")
    .replace(/\/$/, "");
}

let currentWebBaseUrl = deriveWebBaseUrl(defaultApiBaseUrl);

function webAppUrl(path: string): string {
  return `${currentWebBaseUrl}${path.startsWith("/") ? path : `/${path}`}`;
}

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

function AppContent() {
  const insets = useSafeAreaInsets();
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
  const [mobileOverflowOpen, setMobileOverflowOpen] = useState(false);
  const [email, setEmail] = useState("admin@assist.local");
  const [phone, setPhone] = useState("+2348012345678");
  const [firstName, setFirstName] = useState("Assist");
  const [lastName, setLastName] = useState("Member");
  const [password, setPassword] = useState("Password123!");
  const [selectedAccountRole, setSelectedAccountRole] = useState<AccountRole>("INDIVIDUAL_USER");
  const [signupBusinessName, setSignupBusinessName] = useState("");
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const [apiBaseUrl, setApiBaseUrl] = useState(defaultApiBaseUrl);
  const [verificationToken, setVerificationToken] = useState("");
  const [devPhoneCode, setDevPhoneCode] = useState<string | null>(null);

  // Keep module-level currentApiBaseUrl in sync with state for API requests
  useEffect(() => {
    currentApiBaseUrl = apiBaseUrl;
    currentWebBaseUrl = deriveWebBaseUrl(apiBaseUrl);
  }, [apiBaseUrl]);
  const [registeredUser, setRegisteredUser] = useState<RegisterResponse["user"] | null>(null);
  const [nextVerificationStep, setNextVerificationStep] =
    useState<RegisterResponse["nextStep"] | AuthVerificationResponse["nextStep"] | null>(null);
  const [session, setSession] = useState<LoginResponse | null>(null);
  const [viewingPublicProfile, setViewingPublicProfile] = useState<PublicTrustProfile | null>(null);
  const [loadingPublicProfile, setLoadingPublicProfile] = useState(false);
  const [searchingTrustProfile, setSearchingTrustProfile] = useState(false);
  const [groups, setGroups] = useState<PublicGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<PublicGroup | null>(null);
  const [selectedGroupDetail, setSelectedGroupDetail] = useState<GroupDetailResponse | null>(null);
  const [joinMessage, setJoinMessage] = useState("I would like to join this Assist group.");
  const [newGroupName, setNewGroupName] = useState("Assist Round");
  const [newContributionAmount, setNewContributionAmount] = useState("5000");
  const [newContributionFrequency, setNewContributionFrequency] = useState<ContributionFrequency>("MONTHLY");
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
  const [newCooperativeName, setNewCooperativeName] = useState("Assist Cooperative");
  const [newCooperativeLegalName, setNewCooperativeLegalName] = useState("Assist Cooperative Society Limited");
  const [newCooperativeRegistrationNumber, setNewCooperativeRegistrationNumber] = useState("");
  const [newCooperativeTin, setNewCooperativeTin] = useState("");
  const [newCooperativeCertificateReference, setNewCooperativeCertificateReference] = useState("mock-cert-mobile");
  const [inviteCooperativeEmail, setInviteCooperativeEmail] = useState("");
  const [cooperativeProposals, setCooperativeProposals] = useState<CooperativeProposalsListResponse>({ proposals: [] });
  const [governanceReason, setGovernanceReason] = useState("");
  const [myP2PAgreements, setMyP2PAgreements] = useState<P2PAgreementsMineListResponse>({ agreements: [] });
  const [myTradeCreditAgreements, setMyTradeCreditAgreements] = useState<TradeCreditAgreementsMineListResponse>({ agreements: [] });
  const [savedCustomers, setSavedCustomers] = useState<CustomersListResponse>({ customers: [] });
  const [businessReport, setBusinessReport] = useState<MobileBusinessReport | null>(null);
  const [businessBranches, setBusinessBranches] = useState<MobileBranch[]>([]);
  const [businessStaff, setBusinessStaff] = useState<MobileStaff[]>([]);
  const [businessCanManage, setBusinessCanManage] = useState(false);
  const [businessApprovals, setBusinessApprovals] = useState<MobileBranchApproval[]>([]);
  const [businessActivity, setBusinessActivity] = useState<MobileActivityEvent[]>([]);
  const [branchBusy, setBranchBusy] = useState(false);
  const [branchNotice, setBranchNotice] = useState<string | null>(null);
  const [newStaffLogin, setNewStaffLogin] = useState<string | null>(null);
  const [businessCatalog, setBusinessCatalog] = useState<BusinessCatalogListResponse>({ items: [] });
  const [businessProfile, setBusinessProfile] = useState<BusinessProfileResponse>({ profile: null });
  const [invoiceCustomerPrefill, setInvoiceCustomerPrefill] = useState<
    { name: string; phone: string; email: string; nonce: number } | null
  >(null);
  const [invoiceDocumentPrefill, setInvoiceDocumentPrefill] = useState<
    { document: PublicBusinessDocument; nonce: number } | null
  >(null);
  const [sentDocuments, setSentDocuments] = useState<DocumentsListResponse>({ documents: [] });
  // Agreements span types, not just lending — `borrower*` here means "the party
  // who owes" (tenant/buyer/employee), matching the API's field naming.
  const [p2pAgreementType, setP2pAgreementType] = useState<P2PAgreementType | null>(null);
  const [p2pBorrowerEmail, setP2pBorrowerEmail] = useState("");
  const [p2pBorrowerName, setP2pBorrowerName] = useState("");
  const [p2pPrincipalAmount, setP2pPrincipalAmount] = useState("");
  const [p2pInterestEnabled, setP2pInterestEnabled] = useState(false);
  const [p2pInterestAmount, setP2pInterestAmount] = useState("");
  const [p2pSubjectReference, setP2pSubjectReference] = useState("");
  const [p2pDepositAmount, setP2pDepositAmount] = useState("");
  const [p2pScheduleFrequency, setP2pScheduleFrequency] = useState<P2PScheduleFrequency>("ONE_OFF");
  const [p2pPeriodCount, setP2pPeriodCount] = useState("1");
  const [p2pStartAt, setP2pStartAt] = useState("");
  const [p2pPurpose, setP2pPurpose] = useState("");
  const [p2pBorrowerPhone, setP2pBorrowerPhone] = useState("");
  const [p2pBorrowerWhatsappOptIn, setP2pBorrowerWhatsappOptIn] = useState(false);
  const [p2pDueAt, setP2pDueAt] = useState("");
  const [p2pRepaymentAmount, setP2pRepaymentAmount] = useState("");
  // How the payer says they paid — through Assist, or reported as paid outside it.
  const [p2pPayMethod, setP2pPayMethod] = useState<P2PPaymentMethod>("WALLET");
  const [p2pPayReference, setP2pPayReference] = useState("");
  const [p2pBorrowerLookup, setP2pBorrowerLookup] = useState<any>(null);
  const [p2pIsLookingUpBorrower, setP2pIsLookingUpBorrower] = useState(false);
  const [tradeCreditRepaymentAmount, setTradeCreditRepaymentAmount] = useState("");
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
  const [address, setAddress] = useState("1 Assist Way, Ikeja");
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
      // Mock delivery (dev/demo) returns the code so the flow can complete
      // without a real inbox; production sends it by email only.
      if (result.devCode) {
        setResetToken(result.devCode);
        setMessage(`${result.message} (Dev code: ${result.devCode})`);
      } else {
        setMessage(result.message);
      }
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
        role: selectedAccountRole,
        businessName:
          selectedAccountRole === "GROUP_ADMIN" && signupBusinessName.trim()
            ? signupBusinessName.trim()
            : undefined
      });
      setRegisteredUser(response.user);
      setNextVerificationStep(response.nextStep);
      setAuthMode("verify");
      // Mock delivery (dev/demo) returns the codes; production sends them to
      // the user's real email and phone.
      if (response.devVerification?.emailCode) {
        setVerificationToken(response.devVerification.emailCode);
        setDevPhoneCode(response.devVerification.phoneCode ?? null);
        setMessage(
          `Account created. Verification codes sent. (Dev — email: ${response.devVerification.emailCode}, phone: ${response.devVerification.phoneCode ?? "n/a"})`
        );
      } else {
        setMessage("Account created. Enter the codes sent to your email and phone.");
      }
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
      // Queue up the phone code (dev convenience) now that the email one is spent.
      if (devPhoneCode) {
        setVerificationToken(devPhoneCode);
        setDevPhoneCode(null);
      } else {
        setVerificationToken("");
      }
      setMessage(response.nextStep === "CREATE_WALLET" ? "Email verified. You can sign in." : "Email verified. Now enter your phone code.");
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

  async function onSubmitBusinessCac(cacNumber: string) {
    if (!session) {
      return;
    }
    try {
      const next = await updateBusinessProfile(session.tokens.accessToken, { cacNumber });
      setBusinessProfile(next);
      setMessage(
        next.profile?.verified
          ? "Business verified. The ✓ Verified Business badge now appears on everything your customers see."
          : "Registration number saved. We could not verify it — check the RC/BN number and try again."
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to verify business registration.");
    }
  }

  async function onUploadBusinessLogo() {
    if (!session) return;
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.5, base64: true, mediaTypes: ImagePicker.MediaTypeOptions.Images });
    if (result.canceled || !result.assets[0]?.base64) return;
    const asset = result.assets[0];
    const mime = asset.mimeType ?? "image/jpeg";
    const dataUrl = `data:${mime};base64,${asset.base64}`;
    // ~1MB base64 cap mirrors the API DTO limit; a downscaled logo is far under.
    if (dataUrl.length > 1_400_000) {
      setMessage("That image is too large. Pick a smaller logo.");
      return;
    }
    try {
      const next = await updateBusinessProfile(session.tokens.accessToken, { logo: dataUrl });
      setBusinessProfile(next);
      setMessage("Logo saved. It now appears on your invoices and receipts.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to save logo.");
    }
  }

  async function onImportProductsCsv() {
    if (!session) return;
    const picked = await DocumentPicker.getDocumentAsync({
      // Accept text/* too: many phones tag a .csv as text/plain or
      // application/octet-stream, and a strict text/csv filter hides the file.
      type: ["text/csv", "text/comma-separated-values", "text/plain", "application/vnd.ms-excel"],
      copyToCacheDirectory: true
    });
    if (picked.canceled || !picked.assets[0]?.uri) return;
    try {
      // fetch() reads the local file:// uri as text without expo-file-system.
      const csv = await fetch(picked.assets[0].uri).then((r) => r.text());
      if (!csv.trim()) {
        setMessage("That file looks empty.");
        return;
      }
      const result = await importBusinessCatalog(session.tokens.accessToken, csv);
      // Refresh so the imported products show up in item autocomplete.
      setBusinessCatalog(await listBusinessCatalog(session.tokens.accessToken));
      setMessage(
        `Imported ${result.imported} new product${result.imported === 1 ? "" : "s"}` +
          (result.updated ? `, updated ${result.updated}` : "") +
          (result.skipped ? `, skipped ${result.skipped} blank row${result.skipped === 1 ? "" : "s"}` : "") +
          ". Start typing a product name on an invoice to see them."
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to import products.");
    }
  }

  async function onDocumentSentSilently(payload: RecordDocumentPayload) {
    if (!session) {
      return;
    }
    // Silent by design — recording the paper trail (and the customer capture
    // the server does with it) must never interrupt sending the document.
    try {
      await recordDocument(session.tokens.accessToken, payload);
      const [nextDocuments, nextCustomers, nextCatalog] = await Promise.all([
        listDocuments(session.tokens.accessToken),
        listCustomers(session.tokens.accessToken),
        listBusinessCatalog(session.tokens.accessToken)
      ]);
      setSentDocuments(nextDocuments);
      setSavedCustomers(nextCustomers);
      setBusinessCatalog(nextCatalog);
    } catch {
      // Best-effort capture.
    }
  }

  async function onLogDebtorReminders(agreementIds: string[]) {
    if (!session) {
      return;
    }
    // Fire-and-record: the WhatsApp message already left the phone, so a
    // logging failure should never surface as an error to the user.
    try {
      await Promise.all(
        agreementIds.map((agreementId) => logTradeCreditReminder(session.tokens.accessToken, agreementId))
      );
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
    } catch {
      // Reminder logging is best-effort.
    }
  }

  async function onRecordDebtorRepayment(agreementId: string, amount: number) {
    if (!session) {
      return;
    }
    try {
      const result = await recordTradeCreditRepayment(session.tokens.accessToken, agreementId, amount);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setMessage(
        result.nextStep === "AGREEMENT_COMPLETED"
          ? "Payment recorded — this debt is now fully settled."
          : `Payment of NGN ${amount.toLocaleString()} recorded.`
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to record the payment.");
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
      const nextDetail = await getGroupDetail(session.tokens.accessToken, group.id);
      const [nextCycles, nextGovernance] = await Promise.all([
        listVisibleGroupCycles(session.tokens.accessToken, group.id, nextDetail.currentUser.isMember),
        listVisibleGovernanceProposals(session.tokens.accessToken, group.id, nextDetail.currentUser.isMember)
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

  async function onLookupP2PBorrower() {
    if (!session || !p2pAgreementType || !p2pBorrowerEmail.trim()) return;
    setP2pIsLookingUpBorrower(true);
    try {
      // Use type-specific lookup for all agreement types (LENDING, RENT, SERVICE, INSTALLMENT, SALARY_ADVANCE)
      const endpoint = p2pAgreementType === "LENDING"
        ? `${apiBaseUrl}/p2p-agreements/lookup-borrower?email=${encodeURIComponent(p2pBorrowerEmail.trim())}`
        : `${apiBaseUrl}/p2p-agreements/lookup-borrower-by-type?email=${encodeURIComponent(p2pBorrowerEmail.trim())}&type=${p2pAgreementType}`;

      const response = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${session.tokens.accessToken}` }
      });
      const payload = (await response.json()) as { data?: any; error?: any };
      if (response.ok && payload.data) {
        setP2pBorrowerLookup(payload.data);
        // Auto-enable direct debit for high-risk borrowers (LENDING only)
        if (p2pAgreementType === "LENDING" &&
            (payload.data.onTimePaymentRate < 70 || payload.data.defaultedAgreementsCount > 0 ||
             payload.data.financialTrustTier === "NEW" || payload.data.financialTrustTier === "GROWING")) {
          // For mobile, we'll need to handle this in the P2PLoansCard
        }
      } else {
        setP2pBorrowerLookup(null);
      }
    } catch (caught) {
      setP2pBorrowerLookup(null);
    } finally {
      setP2pIsLookingUpBorrower(false);
    }
  }

  async function onProposeP2PAgreement(): Promise<PublicP2PAgreement | undefined> {
    if (!session || !p2pAgreementType) return undefined;

    const spec = uiSpecFor(p2pAgreementType);
    const isScheduled = p2pScheduleFrequency !== "ONE_OFF";
    const periodCount = Math.max(1, Number(p2pPeriodCount) || 1);
    const amount = Number(p2pPrincipalAmount);

    if (!p2pBorrowerEmail.trim() && !p2pBorrowerPhone.trim()) {
      setMessage(`Add the ${spec.counterpartyLabel.toLowerCase()}'s phone number or Assist email.`);
      return undefined;
    }
    if (!p2pBorrowerEmail.trim() && p2pBorrowerName.trim().length < 2) {
      setMessage(`Add the ${spec.counterpartyLabel.toLowerCase()}'s name when inviting by phone.`);
      return undefined;
    }
    if (!Number.isFinite(amount) || amount < 1000) {
      setMessage("Enter an amount of at least NGN 1,000.");
      return undefined;
    }
    if (spec.subjectLabel && p2pSubjectReference.trim().length < 2) {
      setMessage(`Add the ${spec.subjectLabel.toLowerCase()}.`);
      return undefined;
    }
    // A schedule derives its end date from the last period, so it needs a start;
    // a one-off carries its own end-dated due date instead.
    if (isScheduled && !p2pStartAt) {
      setMessage("Pick the date this agreement starts.");
      return undefined;
    }
    if (!isScheduled && !p2pDueAt) {
      setMessage("Pick a due date.");
      return undefined;
    }

    setLoading("p2p");
    setMessage(null);

    try {
      const created = await proposeP2PAgreement(session.tokens.accessToken, {
        agreementType: p2pAgreementType,
        borrowerEmail: p2pBorrowerEmail.trim() || undefined,
        borrowerName: p2pBorrowerName.trim() || undefined,
        principalAmount: amount,
        interestEnabled: spec.supportsInterest ? p2pInterestEnabled : undefined,
        interestAmount: spec.supportsInterest && p2pInterestEnabled ? Number(p2pInterestAmount) || 0 : 0,
        subjectReference: spec.subjectLabel ? p2pSubjectReference.trim() : undefined,
        depositAmount: spec.supportsDeposit && p2pDepositAmount ? Number(p2pDepositAmount) : undefined,
        scheduleFrequency: p2pScheduleFrequency,
        periodCount: isScheduled ? periodCount : undefined,
        startAt: isScheduled ? new Date(p2pStartAt).toISOString() : undefined,
        purpose: p2pPurpose.trim() || undefined,
        governingLawCountry: "NG",
        dueAt: isScheduled ? undefined : new Date(p2pDueAt).toISOString(),
        borrowerPhone: p2pBorrowerPhone.trim() || undefined,
        borrowerWhatsappOptIn: p2pBorrowerWhatsappOptIn
      });
      setP2pAgreementType(null);
      setP2pBorrowerEmail("");
      setP2pBorrowerName("");
      setP2pPrincipalAmount("");
      setP2pInterestEnabled(false);
      setP2pInterestAmount("");
      setP2pSubjectReference("");
      setP2pDepositAmount("");
      setP2pPeriodCount("1");
      setP2pStartAt("");
      setP2pDueAt("");
      setP2pPurpose("");
      setP2pBorrowerPhone("");
      setP2pBorrowerWhatsappOptIn(false);
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      return created.agreement;
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to create the agreement.");
      return undefined;
    } finally {
      setLoading("idle");
    }
  }

  /**
   * Picking a type seeds the cadence defaults. RENT lands on ANNUAL × 2 because
   * Nigerian rent is paid yearly and upfront — a two-year tenancy is the common
   * case, and it is two obligations, not twenty-four.
   */
  function onPickP2PType(type: P2PAgreementType) {
    const spec = uiSpecFor(type);
    const frequency = spec.allowedFrequencies[0];
    setP2pAgreementType(type);
    setP2pScheduleFrequency(frequency);
    setP2pPeriodCount(frequency === "ONE_OFF" ? "1" : type === "RENT" ? "2" : "6");
    setMessage(null);
  }

  async function onLoadP2PDetail(agreementId: string) {
    if (!session) return undefined;
    try {
      return await getP2PAgreementDetail(session.tokens.accessToken, agreementId);
    } catch {
      // The card already shows the summary; a failed schedule fetch shouldn't
      // block the detail sheet from opening.
      return undefined;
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
      setMessage("Trade credit agreement recorded. Share the WhatsApp notice with the buyer if needed.");
      return created.agreement;
    } finally {
      setLoading("idle");
    }
  }

  async function onRespondToTradeCreditAgreement(agreementId: string, status: "ACCEPTED" | "DECLINED") {
    if (!session) {
      return;
    }

    setLoading("tradecredit");
    setMessage(null);

    try {
      await respondToTradeCreditAgreement(session.tokens.accessToken, agreementId, status);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setMessage(
        status === "ACCEPTED"
          ? "Trade credit accepted. Repayment tracking is now active."
          : "Trade credit declined."
      );
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to respond to trade credit.");
    } finally {
      setLoading("idle");
    }
  }

  async function onCancelTradeCreditAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setLoading("tradecredit");
    setMessage(null);

    try {
      await cancelTradeCreditAgreement(session.tokens.accessToken, agreementId);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setMessage("Trade credit proposal cancelled.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to cancel trade credit.");
    } finally {
      setLoading("idle");
    }
  }

  async function onRepayTradeCreditAgreement(agreementId: string) {
    if (!session || !tradeCreditRepaymentAmount || Number(tradeCreditRepaymentAmount) <= 0) {
      setMessage("Enter a valid repayment amount.");
      return;
    }

    setLoading("tradecredit");
    setMessage(null);

    try {
      await repayTradeCreditAgreement(session.tokens.accessToken, agreementId, Number(tradeCreditRepaymentAmount));
      setTradeCreditRepaymentAmount("");
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setMessage("Trade credit repayment recorded.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to repay trade credit.");
    } finally {
      setLoading("idle");
    }
  }

  async function onEvaluateTradeCreditAgreement(agreementId: string) {
    if (!session) {
      return;
    }

    setLoading("tradecredit");
    setMessage(null);

    try {
      await evaluateTradeCreditAgreement(session.tokens.accessToken, agreementId);
      setMyTradeCreditAgreements(await listMyTradeCreditAgreements(session.tokens.accessToken));
      setMessage("Trade credit agreement evaluated.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to evaluate trade credit.");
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

  async function onRepayP2PAgreement(agreementId: string): Promise<MakeP2PPaymentResult | undefined> {
    if (!session || !p2pRepaymentAmount || Number(p2pRepaymentAmount) <= 0) {
      setMessage("Enter a valid amount.");
      return undefined;
    }

    setLoading("p2p");
    setMessage(null);

    try {
      const result = await repayP2PAgreement(session.tokens.accessToken, agreementId, {
        amount: Number(p2pRepaymentAmount),
        method: p2pPayMethod,
        payerReference: p2pPayMethod === "WALLET" ? undefined : p2pPayReference.trim() || undefined
      });
      setP2pRepaymentAmount("");
      setP2pPayReference("");
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
      return result;
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to record the payment.");
      return undefined;
    } finally {
      setLoading("idle");
    }
  }

  async function onConfirmP2PRepayment(repaymentId: string, kind: "confirm" | "dispute") {
    if (!session) return;
    setLoading("p2p");
    setMessage(null);
    try {
      if (kind === "confirm") {
        await confirmP2PRepayment(session.tokens.accessToken, repaymentId);
        setMessage("Payment confirmed.");
      } else {
        await disputeP2PRepayment(session.tokens.accessToken, repaymentId);
        setMessage("Payment disputed.");
      }
      setMyP2PAgreements(await listMyP2PAgreements(session.tokens.accessToken));
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to update the payment.");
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
      setMessage("Done — you've agreed to the group rules. You can now join once you meet the requirements.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Could not save your agreement. Please try again.");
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
    // Member cap is optional: empty means no fixed cap — the admin keeps
    // inviting until the group is started for contribution.
    const trimmedCap = newMemberCap.trim();
    const memberCap = trimmedCap === "" ? undefined : Number(trimmedCap);
    const adminFeeAmount = newAdminFeeEnabled ? Number(newAdminFeeAmount) : 0;

    if (!newGroupName.trim() || !Number.isFinite(contributionAmount) || !Number.isFinite(adminFeeAmount)) {
      setMessage("Enter a valid group name, contribution amount, and admin fee.");
      return;
    }
    if (memberCap !== undefined && (!Number.isInteger(memberCap) || memberCap < 2 || memberCap > 200)) {
      setMessage("Member count must be a whole number between 2 and 200, or left empty.");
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
        contributionFrequency: newContributionFrequency,
        description: "Created from Assist mobile.",
        enforcementMode: "STANDARD",
        ...(memberCap !== undefined ? { memberCap } : {}),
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

  async function onInviteGroupMember(email: string, message: string) {
    if (!session || !selectedGroup || !email.trim()) {
      return;
    }

    setLoading("groupInvite");
    setMessage(null);

    try {
      await inviteGroupMember(session.tokens.accessToken, selectedGroup.id, email, message);
      await loadDashboard(session.tokens.accessToken, selectedGroup.id);
      setMessage(`Invitation sent to ${email.trim()}.`);
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to send invitation.");
    } finally {
      setLoading("idle");
    }
  }

  async function onProposeGroupMemberExit(targetUserId: string, reason: string) {
    if (!session || !selectedGroup || !targetUserId || reason.trim().length < 5) {
      return;
    }

    setLoading("groupProposal");
    setMessage(null);

    try {
      await proposeMemberExit(session.tokens.accessToken, selectedGroup.id, targetUserId, reason);
      await loadDashboard(session.tokens.accessToken, selectedGroup.id);
      setMessage("Removal vote started. Members can now vote.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to start the vote.");
    } finally {
      setLoading("idle");
    }
  }

  async function onProposeGroupPayoutOrder(proposedOrder: string[]) {
    if (!session || !selectedGroup || proposedOrder.length < 2) {
      return;
    }

    setLoading("groupProposal");
    setMessage(null);

    try {
      await proposePayoutOrder(session.tokens.accessToken, selectedGroup.id, proposedOrder);
      await loadDashboard(session.tokens.accessToken, selectedGroup.id);
      setMessage("Payout-order vote started. Members can now vote.");
    } catch (caught) {
      setMessage(caught instanceof Error ? caught.message : "Unable to start the vote.");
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
      nextMyTradeCreditAgreements,
      nextSavedCustomers,
      nextBusinessCatalog,
      nextBusinessProfile,
      nextSentDocuments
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
      listMyTradeCreditAgreements(accessToken).catch(
        (): TradeCreditAgreementsMineListResponse => ({ agreements: [] })
      ),
      listCustomers(accessToken).catch((): CustomersListResponse => ({ customers: [] })),
      listBusinessCatalog(accessToken).catch((): BusinessCatalogListResponse => ({ items: [] })),
      getBusinessProfile(accessToken).catch((): BusinessProfileResponse => ({ profile: null })),
      listDocuments(accessToken).catch((): DocumentsListResponse => ({ documents: [] }))
    ]);
    setCooperatives(nextCooperatives);
    setMyCooperativeInvitations(nextMyCooperativeInvitations);
    setMyReports(nextMyReports);
    setMyP2PAgreements(nextMyP2PAgreements);
    setMyTradeCreditAgreements(nextMyTradeCreditAgreements);
    setSavedCustomers(nextSavedCustomers);
    setBusinessCatalog(nextBusinessCatalog);
    setBusinessProfile(nextBusinessProfile);
    setSentDocuments(nextSentDocuments);
    if (nextCooperatives.cooperatives[0]) {
      setSelectedCooperative(await getCooperativeDetail(accessToken, nextCooperatives.cooperatives[0].id));
    }
    const nextSelectedGroup =
      nextGroups.groups.find((group) => group.id === preferredGroupId) ??
      nextGroups.groups.find((group) => group.status === "ACTIVE") ??
      nextGroups.groups[0] ??
      null;
    const nextDetail = nextSelectedGroup ? await getGroupDetail(accessToken, nextSelectedGroup.id) : null;
    const [nextCycles, nextGovernance] = nextSelectedGroup
      ? await Promise.all([
          listVisibleGroupCycles(accessToken, nextSelectedGroup.id, Boolean(nextDetail?.currentUser.isMember)),
          listVisibleGovernanceProposals(accessToken, nextSelectedGroup.id, Boolean(nextDetail?.currentUser.isMember))
        ])
      : [{ cycles: [] }, { proposals: [] }];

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
    setMobileOverflowOpen(false);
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
  const primaryMobileTabs = session
    ? mobileTabsForRole(session.user.role).map((tab) =>
        tab.id === "account" ? ({ ...tab, id: "more", label: "More", icon: "...", tone: "neutral" } as MobileTabDef) : tab
      )
    : [];
  const overflowMobileTabs = session ? mobileOverflowFor(session.user.role) : [];

  async function loadBranchData(accessToken: string) {
    try {
      const [report, branchList, activityList] = await Promise.all([
        getBusinessReportApi(accessToken),
        listBranchesApi(accessToken),
        getBusinessActivityApi(accessToken)
      ]);
      setBusinessReport(report);
      setBusinessBranches(branchList.branches);
      setBusinessCanManage(branchList.canManage);
      setBusinessActivity(activityList.events);
      if (branchList.canManage) {
        const [staffList, approvalList] = await Promise.all([
          listBusinessStaffApi(accessToken),
          listCreditApprovalsApi(accessToken)
        ]);
        setBusinessStaff(staffList.staff);
        setBusinessApprovals(approvalList.agreements);
      }
    } catch (caught) {
      setBranchNotice(caught instanceof Error ? caught.message : "Unable to load branches.");
    }
  }

  async function onCreateBranchMobile(input: { name: string; code: string; creditLimit: string }) {
    if (!session) return;
    setBranchBusy(true);
    setBranchNotice(null);
    try {
      await createBranchApi(session.tokens.accessToken, {
        name: input.name.trim(),
        code: input.code.trim() || undefined,
        creditLimit: input.creditLimit.trim() === "" ? null : Number(input.creditLimit)
      });
      setBranchNotice("Branch added.");
      await loadBranchData(session.tokens.accessToken);
    } catch (caught) {
      setBranchNotice(caught instanceof Error ? caught.message : "Could not add branch.");
    } finally {
      setBranchBusy(false);
    }
  }

  async function onCreateStaffMobile(input: {
    firstName: string;
    lastName: string;
    contactPhone: string;
    password: string;
    branchId: string;
    role: "MANAGER" | "CASHIER";
  }) {
    if (!session) return;
    setBranchBusy(true);
    setBranchNotice(null);
    setNewStaffLogin(null);
    try {
      const result = await createBusinessStaffApi(session.tokens.accessToken, {
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        contactPhone: input.contactPhone.trim() || undefined,
        password: input.password,
        branchId: input.branchId,
        role: input.role
      });
      setNewStaffLogin(result.loginId);
      setBranchNotice("Staff login created — share the login ID below.");
      await loadBranchData(session.tokens.accessToken);
    } catch (caught) {
      setBranchNotice(caught instanceof Error ? caught.message : "Could not create staff.");
    } finally {
      setBranchBusy(false);
    }
  }

  async function runBranchAction(action: (token: string) => Promise<void>, successMsg: string) {
    if (!session) return;
    setBranchBusy(true);
    setBranchNotice(null);
    try {
      await action(session.tokens.accessToken);
      setBranchNotice(successMsg);
      await loadBranchData(session.tokens.accessToken);
    } catch (caught) {
      setBranchNotice(caught instanceof Error ? caught.message : "Something went wrong.");
    } finally {
      setBranchBusy(false);
    }
  }

  function onSelectMobileTab(tab: MobileTab) {
    setMobileTab(tab);
    setMobileMenuOpen(false);
    setMobileOverflowOpen(false);
    if (tab === "branches" && session) {
      setBranchNotice(null);
      setNewStaffLogin(null);
      void loadBranchData(session.tokens.accessToken);
    }
  }

  function onSelectBottomTab(tab: MobileTabAction) {
    if (tab === "more") {
      setMobileOverflowOpen((open) => !open);
      setMobileMenuOpen(false);
      setNotificationsOpen(false);
      return;
    }
    onSelectMobileTab(tab);
  }

  async function onViewPublicTrustProfile(assistId: string) {
    if (!session?.tokens.accessToken) {
      Alert.alert("Error", "You must be logged in to view profiles");
      return;
    }

    setLoadingPublicProfile(true);
    setSearchingTrustProfile(false);
    try {
      const response = await fetch(`${currentApiBaseUrl}/trust/profile/${assistId}`, {
        headers: { Authorization: `Bearer ${session.tokens.accessToken}` }
      });
      const data = (await response.json()) as ApiEnvelope<{ profile: PublicTrustProfile }>;
      if (data.data?.profile) {
        setViewingPublicProfile(data.data.profile);
      } else {
        Alert.alert("Error", "Profile not found");
      }
    } catch (error) {
      Alert.alert("Error", error instanceof Error ? error.message : "Failed to load profile");
    } finally {
      setLoadingPublicProfile(false);
    }
  }

  async function onShareTrustProfile(assistId: string) {
    const profileUrl = `${currentWebBaseUrl}/trust/profile/${assistId}`;
    try {
      await Sharing.shareAsync(profileUrl, {
        mimeType: "text/plain",
        dialogTitle: "Share Trust Profile"
      });
    } catch (error) {
      Alert.alert("Share", `Profile URL: ${profileUrl}`);
    }
  }

  async function onShareMyTrustProfile() {
    if (!session?.user?.assistId) {
      Alert.alert("Error", "Unable to find your Assist ID");
      return;
    }

    const profileUrl = `${currentWebBaseUrl}/trust/profile/${session.user.assistId}`;
    try {
      await Sharing.shareAsync(profileUrl, {
        mimeType: "text/plain",
        dialogTitle: "Share My Trust Profile"
      });
    } catch (error) {
      // Fallback: show the URL so user can copy it
      Alert.alert("Share My Profile", `Your profile URL:\n\n${profileUrl}\n\nCopy this link to share with others.`);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboard}
      >
        <ScrollView contentContainerStyle={styles.container}>
          {!session ? (
            <View style={styles.authHeaderMinimal}>
              <Text style={styles.authLogoText}>assist</Text>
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
                  onPress={() => {
                    setMobileMenuOpen((open) => !open);
                    setMobileOverflowOpen(false);
                    setNotificationsOpen(false);
                  }}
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
                  onPress={() => {
                    setNotificationsOpen((open) => !open);
                    setMobileMenuOpen(false);
                    setMobileOverflowOpen(false);
                  }}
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
                <MobileAccountMenu
                  onAccount={() => onSelectMobileTab("account")}
                  onChatSupport={() => Linking.openURL("mailto:support@assist.africa")}
                  onPrivacyPolicy={() => Linking.openURL("https://assist.africa/privacy")}
                  onSignOut={onSignOut}
                />
              ) : null}

              {mobileTab === "account" ? (
                <AccountScreen
                  user={session?.user}
                  onSignOut={onSignOut}
                  identityVerified={Boolean(verificationStatus?.verification?.identityVerified)}
                  onNavigateTab={onSelectMobileTab}
                  businessProfile={session.user.role === "GROUP_ADMIN" ? businessProfile.profile : null}
                  onSubmitCac={onSubmitBusinessCac}
                  onUploadLogo={onUploadBusinessLogo}
                  onImportProducts={onImportProductsCsv}
                  productCount={businessCatalog.items.length}
                />
              ) : null}


              {mobileTab === "groups" ? (
                <>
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
                    contributionFrequency={newContributionFrequency}
                    disabled={loading !== "idle"}
                    groupName={newGroupName}
                    isSubmitting={loading === "createGroup"}
                    memberCap={newMemberCap}
                    onCreate={onCreateMobileGroup}
                    setAdminFeeAmount={setNewAdminFeeAmount}
                    setAdminFeeEnabled={setNewAdminFeeEnabled}
                    setContributionAmount={setNewContributionAmount}
                    setContributionFrequency={setNewContributionFrequency}
                    setGroupName={setNewGroupName}
                    setMemberCap={setNewMemberCap}
                  />
                </View>
              )}

              <GroupsCard
                currentUserId={session.user.id}
                cycles={cycles}
                disabled={loading !== "idle"}
                governanceProposals={governanceProposals.proposals}
                groups={groups}
                isInviting={loading === "groupInvite"}
                isPaying={loading === "pay"}
                isProposing={loading === "groupProposal"}
                isStartingGroup={loading === "admin"}
                isSubmitting={loading === "group"}
                joinMessage={joinMessage}
                joinAdminFeeMode={joinAdminFeeMode}
                lastPayment={lastPayment}
                onCastVote={onCastVote}
                onConsent={onConsentToJoinGroup}
                onInviteMember={onInviteGroupMember}
                onJoin={onJoinSelectedGroup}
                onNavigateTab={onSelectMobileTab}
                onPay={onPay}
                onProposeMemberExit={onProposeGroupMemberExit}
                onProposePayoutOrder={onProposeGroupPayoutOrder}
                onRefresh={onRefresh}
                onRequestJoin={onRequestToJoinSelectedGroup}
                onSelect={onSelectGroup}
                onStartGroup={onStartSelectedGroup}
                selectedGroup={selectedGroup}
                selectedGroupDetail={selectedGroupDetail}
                setJoinMessage={setJoinMessage}
                setJoinAdminFeeMode={setJoinAdminFeeMode}
              />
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

              {mobileTab === "trust" && !viewingPublicProfile && !searchingTrustProfile ? (
                <>
                  <ScoreCard score={assistScore} isBusiness={session.user.role === "GROUP_ADMIN"} />
                  <VerificationChecklist
                    bankLinked={Boolean(verificationStatus?.verification?.financialProfileVerified)}
                    emailVerified={session.user.emailVerified}
                    identityVerified={Boolean(verificationStatus?.verification?.identityVerified)}
                    isVerifyingIdentity={loading === "identity"}
                    onVerifyIdentity={onVerifyIdentity}
                    phoneVerified={session.user.phoneVerified}
                  />

                  <View style={{ marginHorizontal: 16, marginVertical: 16, gap: 12 }}>
                    <Pressable
                      onPress={() => onShareMyTrustProfile()}
                      style={{
                        backgroundColor: theme.primary,
                        paddingVertical: 12,
                        borderRadius: 8,
                        alignItems: "center"
                      }}
                    >
                      <Text style={{ color: "white", fontWeight: "600", fontSize: 16 }}>📤 Share My Profile</Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setSearchingTrustProfile(true)}
                      style={{
                        backgroundColor: theme.surfaceContainer,
                        paddingVertical: 12,
                        borderRadius: 8,
                        alignItems: "center"
                      }}
                    >
                      <Text style={{ color: theme.onSurface, fontWeight: "600", fontSize: 16 }}>🔍 Search Trust Profiles</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}

              {searchingTrustProfile ? (
                <TrustSearchScreen
                  onProfileFound={onViewPublicTrustProfile}
                  isLoading={loadingPublicProfile}
                  onGoBack={() => setSearchingTrustProfile(false)}
                />
              ) : null}

              {viewingPublicProfile ? (
                <PublicTrustProfileScreen
                  profile={viewingPublicProfile}
                  isLoading={loadingPublicProfile}
                  onGoBack={() => setViewingPublicProfile(null)}
                />
              ) : null}

              {mobileTab === "agreements" ? (
                <P2PLoansCard
                  agreementType={p2pAgreementType}
                  agreements={myP2PAgreements.agreements}
                  borrowerEmail={p2pBorrowerEmail}
                  borrowerName={p2pBorrowerName}
                  borrowerPhone={p2pBorrowerPhone}
                  borrowerWhatsappOptIn={p2pBorrowerWhatsappOptIn}
                  borrowerLookup={p2pBorrowerLookup}
                  isLookingUpBorrower={p2pIsLookingUpBorrower}
                  onLookupBorrower={onLookupP2PBorrower}
                  currentUserId={session.user.id}
                  depositAmount={p2pDepositAmount}
                  disabled={loading !== "idle"}
                  dueAt={p2pDueAt}
                  interestEnabled={p2pInterestEnabled}
                  interestAmount={p2pInterestAmount}
                  isSubmitting={loading === "p2p"}
                  onCancel={onCancelP2PAgreement}
                  onConfirmRepayment={onConfirmP2PRepayment}
                  onEvaluate={onEvaluateP2PAgreement}
                  onLoadDetail={onLoadP2PDetail}
                  onPickType={onPickP2PType}
                  onPropose={onProposeP2PAgreement}
                  onRepay={onRepayP2PAgreement}
                  onRespond={onRespondToP2PAgreement}
                  payMethod={p2pPayMethod}
                  payReference={p2pPayReference}
                  periodCount={p2pPeriodCount}
                  principalAmount={p2pPrincipalAmount}
                  purpose={p2pPurpose}
                  repaymentAmount={p2pRepaymentAmount}
                  scheduleFrequency={p2pScheduleFrequency}
                  setAgreementType={setP2pAgreementType}
                  setBorrowerEmail={setP2pBorrowerEmail}
                  setBorrowerName={setP2pBorrowerName}
                  setBorrowerPhone={setP2pBorrowerPhone}
                  setBorrowerWhatsappOptIn={setP2pBorrowerWhatsappOptIn}
                  setDepositAmount={setP2pDepositAmount}
                  setDueAt={setP2pDueAt}
                  setInterestEnabled={setP2pInterestEnabled}
                  setInterestAmount={setP2pInterestAmount}
                  setPayMethod={setP2pPayMethod}
                  setPayReference={setP2pPayReference}
                  setPeriodCount={setP2pPeriodCount}
                  setPrincipalAmount={setP2pPrincipalAmount}
                  setPurpose={setP2pPurpose}
                  setRepaymentAmount={setP2pRepaymentAmount}
                  setScheduleFrequency={setP2pScheduleFrequency}
                  setStartAt={setP2pStartAt}
                  setSubjectReference={setP2pSubjectReference}
                  startAt={p2pStartAt}
                  subjectReference={p2pSubjectReference}
                />
              ) : null}

              {mobileTab === "invoice" ? (
                <InvoiceScreen
                  businessName={businessProfile.profile?.businessName ?? `${session.user.firstName} ${session.user.lastName}`.trim()}
                  businessVerified={Boolean(businessProfile.profile?.verified)}
                  businessLogo={businessProfile.profile?.logo ?? null}
                  catalogItems={businessCatalog.items}
                  onSetupTradeCredit={(payload) => {
                    setTradeCreditPrefill({ ...payload, nonce: Date.now() });
                    onSelectMobileTab("tradecredit");
                  }}
                  savedCustomers={savedCustomers.customers}
                  onDocumentSent={onDocumentSentSilently}
                  sentDocuments={sentDocuments.documents}
                  prefillCustomer={invoiceCustomerPrefill}
                  prefillDocument={invoiceDocumentPrefill}
                />
              ) : null}

              {mobileTab === "tradecredit" ? (
                <TradeCreditScreen
                  agreements={myTradeCreditAgreements.agreements}
                  currentUserId={session.user.id}
                  isProposing={loading === "tradecredit"}
                  onCancel={onCancelTradeCreditAgreement}
                  onEvaluate={onEvaluateTradeCreditAgreement}
                  onPropose={onProposeTradeCreditFromScreen}
                  onReminder={(agreementId) => onLogDebtorReminders([agreementId])}
                  onRepay={onRepayTradeCreditAgreement}
                  onRespond={onRespondToTradeCreditAgreement}
                  prefill={tradeCreditPrefill}
                  repaymentAmount={tradeCreditRepaymentAmount}
                  setRepaymentAmount={setTradeCreditRepaymentAmount}
                />
              ) : null}

              {mobileTab === "customers" ? (
                <CustomersScreen
                  customers={savedCustomers.customers}
                  onNewInvoice={(customer) => {
                    setInvoiceCustomerPrefill({
                      name: customer.name,
                      phone: customer.phone,
                      email: customer.email ?? "",
                      nonce: Date.now()
                    });
                    onSelectMobileTab("invoice");
                  }}
                />
              ) : null}

              {mobileTab === "branches" ? (
                <BranchesScreen
                  report={businessReport}
                  branches={businessBranches}
                  staff={businessStaff}
                  approvals={businessApprovals}
                  activity={businessActivity}
                  canManage={businessCanManage}
                  isSubmitting={branchBusy}
                  notice={branchNotice}
                  newLogin={newStaffLogin}
                  onCreateBranch={onCreateBranchMobile}
                  onCreateStaff={onCreateStaffMobile}
                  onSaveLimit={(branchId, creditLimit) =>
                    runBranchAction(
                      (token) =>
                        updateBranchApi(token, branchId, {
                          name: businessBranches.find((b) => b.id === branchId)?.name ?? "Branch",
                          creditLimit: creditLimit.trim() === "" ? null : Number(creditLimit)
                        }).then(() => undefined),
                      "Credit limit updated."
                    )
                  }
                  onDeactivateStaff={(staffId) =>
                    runBranchAction((token) => setStaffActiveApi(token, staffId, false).then(() => undefined), "Staff disabled.")
                  }
                  onApprove={(id) =>
                    runBranchAction((token) => approveCreditApi(token, id).then(() => undefined), "Approved — buyer notified.")
                  }
                  onReject={(id) =>
                    runBranchAction((token) => rejectCreditApi(token, id).then(() => undefined), "Declined.")
                  }
                />
              ) : null}

              {mobileTab === "documents" ? (
                <DocumentsScreen
                  documents={sentDocuments.documents}
                  onDuplicate={(document) => {
                    setInvoiceDocumentPrefill({ document, nonce: Date.now() });
                    onSelectMobileTab("invoice");
                  }}
                />
              ) : null}

              {mobileTab === "debtors" ? (
                <DebtorsScreen
                  agreements={myTradeCreditAgreements.agreements}
                  businessName={businessProfile.profile?.businessName ?? `${session.user.firstName} ${session.user.lastName}`.trim()}
                  businessVerified={Boolean(businessProfile.profile?.verified)}
                  currentUserId={session.user.id}
                  onCreateAgreement={() => onSelectMobileTab("tradecredit")}
                  onRecordPayment={onRecordDebtorRepayment}
                  onReminderSent={onLogDebtorReminders}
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

              {mobileTab === "cooperatives" ? (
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
              ) : null}

              {mobileTab === "governance" ? (
                <View style={styles.card}>
                  <Text style={styles.cardKicker}>Governance</Text>
                  <Text style={styles.cardTitle}>Cooperative Votes & Proposals</Text>
                  <Text style={styles.body}>View and cast votes on cooperative proposals, member decisions, and policy changes.</Text>
                  {governanceProposals.proposals.length > 0 ? (
                    <View>
                      {governanceProposals.proposals.slice(0, 5).map((proposal) => (
                        <View key={proposal.id} style={styles.card}>
                          <Text style={styles.cardKicker}>{proposal.type}</Text>
                          <Text style={styles.cardTitle}>Governance Proposal</Text>
                          <Text style={styles.body}>State: {proposal.state}</Text>
                        </View>
                      ))}
                    </View>
                  ) : (
                    <Text style={styles.emptyText}>No active proposals</Text>
                  )}
                </View>
              ) : null}

              {mobileTab === "home" ? (
                <>
                  {/* Businesses collect into their own bank account (Mono link),
                      so the wallet setup/hero only applies to non-business roles. */}
                  {session.user.role !== "GROUP_ADMIN" && !wallet?.wallet ? (
                    <AlertBanner
                      body="Your wallet powers contributions, lending repayments, and payouts. It takes a minute."
                      title="Complete your wallet setup"
                      tone="info"
                    />
                  ) : null}

                  {session.user.role !== "GROUP_ADMIN" ? (
                    <WalletHeroCard
                      accountType="INDIVIDUAL"
                      balance={wallet?.wallet?.balance ?? 0}
                      hasWallet={Boolean(wallet?.wallet)}
                      onNavigate={setMobileTab}
                    />
                  ) : null}

                  {session.user.role === "GROUP_ADMIN" ? (
                    <BusinessDashboardCard
                      assistScore={assistScore}
                      onNavigate={setMobileTab}
                      user={session.user}
                      agreements={myTradeCreditAgreements.agreements}
                      userId={session.user.id}
                      identityVerified={Boolean(verificationStatus?.verification?.identityVerified)}
                      bankLinked={Boolean(verificationStatus?.verification?.financialProfileVerified)}
                      onLinkBank={() =>
                        setMessage(
                          "Bank linking with Mono is on the way. You'll connect the account your customers already pay into — no need to change how you collect."
                        )
                      }
                    />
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

                  <View style={{ height: 20 }} />
                </>
              ) : null}
            </>
          ) : (
            <View style={styles.authCard}>
              {authMode === "login" ? (
                <>
                  <View style={styles.authCardHeader}>
                    <Text style={styles.authCardTitle}>Welcome back</Text>
                    <Text style={styles.authCardSubtitle}>Sign in to your account</Text>
                  </View>
                  <View style={styles.authCardFields}>
                    <Field
                      autoCapitalize="none"
                      keyboardType="email-address"
                      label="Email address"
                      onChangeText={setEmail}
                      placeholder="your@email.com"
                      value={email}
                    />
                    <Field
                      label="Password"
                      onChangeText={setPassword}
                      placeholder="••••••••"
                      secureTextEntry
                      value={password}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={loading !== "idle"}
                    onPress={onLogin}
                    style={[styles.primaryButton, styles.authPrimaryButton, loading !== "idle" && styles.buttonDisabled]}
                  >
                    {loading === "login" ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Sign in</Text>
                    )}
                  </Pressable>
                  <View style={styles.authDivider} />
                  <View style={styles.authFooterContainer}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => { setAuthMode("forgot"); setForgotStep("request"); }}
                      style={styles.authFooterLinkModern}
                    >
                      <Text style={styles.authFooterTextLink}>Forgot password?</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={() => { setAuthMode("register"); setRegisterStep("type"); }} style={styles.authFooterLinkModern}>
                      <Text style={styles.authFooterTextLink}>Create account</Text>
                    </Pressable>
                  </View>
                </>
              ) : null}

              {authMode === "forgot" ? (
                <View style={styles.authCard}>
                  <View style={styles.authCardHeader}>
                    <Text style={styles.authCardTitle}>
                      {forgotStep === "request" ? "Reset password" : "Confirm code"}
                    </Text>
                    <Text style={styles.authCardSubtitle}>
                      {forgotStep === "request"
                        ? "We'll send you a reset code to your email."
                        : `Check your email for the code.`}
                    </Text>
                  </View>
                  {forgotStep === "request" ? (
                    <>
                      <View style={styles.authCardFields}>
                        <Field
                          autoCapitalize="none"
                          keyboardType="email-address"
                          label="Email address"
                          onChangeText={setEmail}
                          placeholder="your@email.com"
                          value={email}
                        />
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={loading !== "idle"}
                        onPress={onRequestPasswordReset}
                        style={[styles.primaryButton, styles.authPrimaryButton, loading !== "idle" && styles.buttonDisabled]}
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
                      <View style={styles.authCardFields}>
                        <Field label="Reset code" onChangeText={setResetToken} value={resetToken} placeholder="••••" />
                        <Field
                          label="New password"
                          onChangeText={setResetNewPassword}
                          placeholder="••••••••"
                          secureTextEntry
                          value={resetNewPassword}
                        />
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        disabled={loading !== "idle"}
                        onPress={onSubmitPasswordReset}
                        style={[styles.primaryButton, styles.authPrimaryButton, loading !== "idle" && styles.buttonDisabled]}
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
                        style={styles.authFooterLinkModern}
                      >
                        <Text style={styles.authFooterTextLink}>Try a different email</Text>
                      </Pressable>
                    </>
                  )}
                  <View style={styles.authDivider} />
                  <Pressable accessibilityRole="button" onPress={() => setAuthMode("login")} style={styles.authFooterLinkModern}>
                    <Text style={styles.authFooterTextLink}>← Back to sign in</Text>
                  </Pressable>
                </View>
              ) : null}

              {authMode === "register" && registerStep === "type" ? (
                <View style={styles.authCard}>
                  <View style={styles.authCardHeader}>
                    <Text style={styles.authCardTitle}>Create account</Text>
                    <Text style={styles.authCardSubtitle}>What type of account?</Text>
                  </View>
                  <AccountTypeCarousel
                    onSelect={setSelectedAccountRole}
                    options={accountRoleOptions}
                    selected={selectedAccountRole}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setRegisterStep("form")}
                    style={[styles.primaryButton, styles.authPrimaryButton]}
                  >
                    <Text style={styles.primaryButtonText}>Continue</Text>
                  </Pressable>
                  <View style={styles.authDivider} />
                  <Pressable accessibilityRole="button" onPress={() => setAuthMode("login")} style={styles.authFooterLinkModern}>
                    <Text style={styles.authFooterTextLink}>Already have an account? Log in</Text>
                  </Pressable>
                </View>
              ) : null}

              {authMode === "register" && registerStep === "form" ? (
                <View style={styles.authCard}>
                  <Pressable accessibilityRole="button" onPress={() => setRegisterStep("type")} style={styles.authBackChip}>
                    <Text style={styles.authBackChipText}>‹ Change account type</Text>
                  </Pressable>
                  <View style={styles.authCardHeader}>
                    <Text style={styles.authCardTitle}>Create account</Text>
                    <Text style={styles.authCardSubtitle}>
                      {accountRoleOptions.find((option) => option.role === selectedAccountRole)?.description}
                    </Text>
                  </View>
                  <View style={styles.authCardFields}>
                    <View style={styles.formGrid}>
                      <Field label="First name" onChangeText={setFirstName} value={firstName} />
                      <Field label="Last name" onChangeText={setLastName} value={lastName} />
                    </View>
                    {selectedAccountRole === "GROUP_ADMIN" ? (
                      <Field
                        label="Business name"
                        onChangeText={setSignupBusinessName}
                        value={signupBusinessName}
                      />
                    ) : null}
                    <Field
                      autoCapitalize="none"
                      keyboardType="email-address"
                      label="Email address"
                      onChangeText={setEmail}
                      placeholder="your@email.com"
                      value={email}
                    />
                    <Field
                      keyboardType="phone-pad"
                      label="Phone number"
                      onChangeText={setPhone}
                      placeholder="+234..."
                      value={phone}
                    />
                    <Field
                      label="Password"
                      onChangeText={setPassword}
                      placeholder="••••••••"
                      secureTextEntry
                      value={password}
                    />
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    disabled={loading !== "idle"}
                    onPress={onRegister}
                    style={[styles.primaryButton, styles.authPrimaryButton, loading !== "idle" && styles.buttonDisabled]}
                  >
                    {loading === "register" ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Create account</Text>
                    )}
                  </Pressable>
                  <View style={styles.authDivider} />
                  <Pressable accessibilityRole="button" onPress={() => setAuthMode("login")} style={styles.authFooterLinkModern}>
                    <Text style={styles.authFooterTextLink}>Already have an account? Log in</Text>
                  </Pressable>
                </View>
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
      <Modal
        animationType="slide"
        onRequestClose={() => setMobileOverflowOpen(false)}
        transparent
        visible={Boolean(session && mobileOverflowOpen)}
      >
        <View style={styles.mobileMoreBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setMobileOverflowOpen(false)} />
          <View style={[styles.mobileMoreSheet, { paddingBottom: (Platform.OS === "android" ? insets.bottom : 8) + 16 }]}>
            <View style={styles.mobileMoreHandle} />
            <MobileOverflowMenu activeTab={mobileTab} onSelectTab={onSelectMobileTab} tabs={overflowMobileTabs} />
          </View>
        </View>
      </Modal>
      {session ? (
        <MobileTabBar
          activeTab={mobileTab}
          overflowOpen={mobileOverflowOpen}
          onSelectTab={onSelectBottomTab}
          tabs={primaryMobileTabs}
          bottomInset={insets.bottom}
        />
      ) : null}
      <StatusBar style={nativePage.statusBarStyle} />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppContent />
    </SafeAreaProvider>
  );
}

function MobileAccountMenu({
  onAccount,
  onChatSupport,
  onPrivacyPolicy,
  onSignOut
}: {
  onAccount: () => void;
  onChatSupport: () => void;
  onPrivacyPolicy: () => void;
  onSignOut: () => void;
}) {
  const items = [
    { label: "Account", detail: "Profile and verification", marker: "A", onPress: onAccount },
    { label: "Privacy policy", detail: "How Assist handles data", marker: "P", onPress: onPrivacyPolicy },
    { label: "Chat support", detail: "Get help from Assist", marker: "?", onPress: onChatSupport },
    { label: "Sign out", detail: "Leave this session", marker: "X", onPress: onSignOut, danger: true }
  ];

  return (
    <View style={styles.accountMenuPanel}>
      <Text style={styles.accountMenuTitle}>Menu</Text>
      {items.map((item) => (
        <Pressable accessibilityRole="button" key={item.label} onPress={item.onPress} style={styles.accountMenuItem}>
          <View style={[styles.accountMenuMarker, item.danger && styles.accountMenuMarkerDanger]}>
            <Text style={[styles.accountMenuMarkerText, item.danger && styles.accountMenuMarkerTextDanger]}>{item.marker}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.accountMenuItemLabel, item.danger && styles.accountMenuItemLabelDanger]}>{item.label}</Text>
            <Text style={styles.accountMenuItemDetail}>{item.detail}</Text>
          </View>
        </Pressable>
      ))}
    </View>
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
          onPress={() => onNavigate("account")}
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

/** "year" -> "Year", so schedule rows read "Year 2" / "Month 3". */
function capitalise(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Turns a raw enum into human text: READY_TO_PAY -> "Ready to pay",
 * MONTHLY -> "Monthly", NEEDS_ATTENTION -> "Needs attention". Users should never
 * see SCREAMING_SNAKE_CASE.
 */
function humanizeEnum(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .split("_")
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());
}

/** Status colour for a group card, mirroring the web statusTone(). */
function groupStatusTone(status: string): string {
  if (status === "ACTIVE") return theme.primary;
  if (status === "PENDING" || status === "SETUP" || status === "OPEN") return theme.warning;
  return theme.onSurfaceVariant;
}

function payMethodLabel(method: P2PPaymentMethod): string {
  if (method === "WALLET") return "Assist wallet";
  if (method === "BANK_TRANSFER") return "Bank transfer";
  if (method === "CASH") return "Cash";
  return "Other";
}

/**
 * WhatsApp share for a payment receipt. For a reported (unconfirmed) payment the
 * link carries the confirm token and the growth copy inviting the payee in.
 */
function buildReceiptShareUrl(input: {
  repayment: P2PRepaymentSummary;
  agreement: PublicP2PAgreement;
  shareToken: string | null;
}): string {
  const { repayment, agreement, shareToken } = input;
  const spec = uiSpecFor(agreement.agreementType);
  const lines = [
    `✓ Paid via Assist — receipt ${repayment.receiptNumber}`,
    `NGN ${repayment.amount.toLocaleString()} for ${spec.documentTitle.toLowerCase()}${
      agreement.subjectReference ? ` (${agreement.subjectReference})` : ""
    }.`
  ];
  if (repayment.confirmation !== "WITNESSED" && shareToken) {
    lines.push(
      "",
      `Confirm you received it: ${webAppUrl(`/receipts/${repayment.id}?token=${shareToken}`)}`,
      "",
      `On Assist you can document your ${spec.obligorLabel.toLowerCase()}s, issue receipts, and send payment reminders — at zero cost. Get started free.`
    );
  } else {
    lines.push("", `View receipt: ${webAppUrl(`/receipts/${repayment.id}`)}`);
  }
  return `https://wa.me/?text=${encodeURIComponent(lines.join("\n"))}`;
}

/**
 * A centered, z-indexed success overlay — the global-standard pattern for a
 * confirmation. Previously these were inline <View>s rendered at the top of a
 * screen, which pushed the page content down instead of floating over it.
 * Rendering inside a <Modal transparent> lifts it above everything.
 */
function SuccessModal({
  visible,
  onClose,
  kicker,
  title,
  body,
  children
}: {
  visible: boolean;
  onClose: () => void;
  kicker: string;
  title: string;
  body?: string;
  children?: React.ReactNode;
}) {
  return (
    <Modal animationType="fade" onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.successOverlay}>
        <View style={styles.successCard}>
          <View style={styles.successMark}>
            <Text style={styles.successMarkText}>✓</Text>
          </View>
          <Text style={styles.successKicker}>{kicker}</Text>
          <Text style={styles.successTitle}>{title}</Text>
          {body ? <Text style={styles.successBody}>{body}</Text> : null}
          {children}
        </View>
      </View>
    </Modal>
  );
}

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
  businessVerified?: boolean;
  logo?: string | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  items: Array<{ description: string; quantity: string; unitCost: string }>;
  totalSold: number;
  amountPaid: number;
  balance: number;
}): string {
  const { businessName, businessVerified, logo, customerName, customerPhone, customerEmail, items, totalSold, amountPaid, balance } = params;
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
    .verified { display: inline-block; background: #d4f3dd; color: #0a4a1f; padding: 3px 10px; border-radius: 12px; font-size: 11px; font-weight: 900; margin-left: 8px; vertical-align: middle; }
  </style></head><body>
    <div class="head">
      <div style="display:flex;align-items:center;gap:12px;">
        ${logo ? `<img src="${logo}" style="width:48px;height:48px;border-radius:8px;object-fit:contain;"/>` : ""}
        <div><div class="brand">${(businessName || "Your Business").replace(/</g, "&lt;")}${businessVerified ? '<span class="verified">✓ VERIFIED BUSINESS</span>' : ""}</div><div class="sub">Powered by Assist</div></div>
      </div>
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
    <div class="foot">Generated with Assist · assist.africa</div>
  </body></html>`;
}

type InvoiceItem = { id: string; description: string; quantity: string; unitCost: string };
type InvoiceMode = "choice" | "scan" | "manual" | "review";

/**
 * The business's sales paper trail: every invoice and receipt ever sent,
 * filterable by kind and searchable by customer — whether or not anything
 * was owed at the time.
 */
function DocumentHistory({
  documents,
  onResend
}: {
  documents: PublicBusinessDocument[];
  onResend?: (doc: PublicBusinessDocument) => void;
}) {
  type DocFilter = "all" | "INVOICE" | "RECEIPT";
  const [filter, setFilter] = useState<DocFilter>("all");
  const [query, setQuery] = useState("");
  const groupedDocuments = useMemo(() => groupBusinessDocuments(documents), [documents]);

  if (documents.length === 0) {
    return null;
  }

  const q = query.trim().toLowerCase();
  const visible = groupedDocuments.filter((group) => {
    const doc = group.document;
    if (filter !== "all" && doc.kind !== filter) {
      return false;
    }
    if (!q) {
      return true;
    }
    return doc.customerName.toLowerCase().includes(q) || (doc.customerPhone ?? "").includes(q);
  });

  return (
    <View style={[styles.card, { marginTop: 16 }]}>
      <View style={styles.cardHeader}>
        <Text style={styles.sectionTitle}>Sent documents</Text>
        <Text style={styles.textButton}>{groupedDocuments.length}</Text>
      </View>

      <View style={{ flexDirection: "row", gap: 8, marginBottom: 10 }}>
        {(
          [
            ["all", "All"],
            ["INVOICE", "Invoices"],
            ["RECEIPT", "Receipts"],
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
              <Text style={[styles.lendingFilterPillText, active && styles.lendingFilterPillTextActive]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <TextInput
        accessibilityLabel="Search sent documents"
        onChangeText={setQuery}
        placeholder="Search customer name or phone"
        placeholderTextColor={theme.onSurfaceVariant}
        style={styles.input}
        value={query}
      />

      {onResend ? (
        <Text style={[styles.emptyText, { marginBottom: 6 }]}>Tap a document to resend or duplicate it.</Text>
      ) : null}

      {visible.length === 0 ? (
        <Text style={styles.emptyText}>Nothing matches this filter.</Text>
      ) : (
        visible.slice(0, 20).map((group) => {
          const doc = group.document;
          const isInvoice = doc.kind === "INVOICE";
          const channels = [...new Set(group.deliveries.map((delivery) => delivery.channel))]
            .map((channel) => (channel === "WHATSAPP" ? "WhatsApp" : "PDF"))
            .join(" + ");
          return (
            <Pressable
              accessibilityRole="button"
              key={group.id}
              onPress={() => onResend?.(doc)}
              style={styles.transactionRow}
            >
              <View style={styles.transactionIcon}>
                <Text style={styles.transactionIconText}>{isInvoice ? "📄" : "🧾"}</Text>
              </View>
              <View style={styles.transactionDetails}>
                <Text numberOfLines={1} style={styles.transactionTitle}>
                  {doc.customerName}
                </Text>
                <Text style={styles.transactionMeta}>
                  {isInvoice ? "Invoice" : "Receipt"} · {new Date(group.firstSentAt).toLocaleDateString()} ·{" "}
                  {channels}
                  {group.deliveries.length > 1 ? ` · ${group.deliveries.length} sends` : ""}
                </Text>
              </View>
              <View style={styles.transactionAmountColumn}>
                <Text style={styles.transactionAmountDebit}>₦{doc.totalSold.toLocaleString()}</Text>
                {doc.balance > 0 ? (
                  <Text style={[styles.transactionMeta, { color: theme.danger }]}>
                    ₦{doc.balance.toLocaleString()} owing
                  </Text>
                ) : (
                  <Text style={[styles.transactionMeta, { color: theme.success }]}>Paid in full</Text>
                )}
              </View>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

function InvoiceScreen({
  businessName: initialBusinessName,
  businessVerified = false,
  businessLogo = null,
  catalogItems = [],
  onSetupTradeCredit,
  savedCustomers = [],
  onDocumentSent,
  sentDocuments = [],
  prefillCustomer,
  prefillDocument,
}: {
  businessName: string;
  businessVerified?: boolean;
  businessLogo?: string | null;
  catalogItems?: PublicBusinessCatalogItem[];
  onSetupTradeCredit: (payload: { buyerPhone: string; creditAmount: string; goodsDescription: string }) => void;
  savedCustomers?: PublicBusinessCustomer[];
  onDocumentSent?: (payload: RecordDocumentPayload) => void;
  sentDocuments?: PublicBusinessDocument[];
  prefillCustomer?: { name: string; phone: string; email: string; nonce: number } | null;
  prefillDocument?: { document: PublicBusinessDocument; nonce: number } | null;
}) {
  // Navigation
  const [mode, setMode] = useState<InvoiceMode>("choice");
  const [imageUri, setImageUri] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  // Which item row is being edited, for showing filtered product suggestions.
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);

  // Customer info (both paths)
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");

  // Invoice/Receipt items (both paths)
  const [items, setItems] = useState<InvoiceItem[]>([newInvoiceItem()]);
  const [totalSold, setTotalSold] = useState("");
  const [amountPaid, setAmountPaid] = useState("");

  // Line items drive the total: as soon as any row has quantity × cost, the
  // Total sold field fills itself (and keeps updating as rows change).
  const itemsTotal = items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0) * (Number(item.unitCost) || 0),
    0
  );
  useEffect(() => {
    if (itemsTotal > 0) {
      setTotalSold(String(itemsTotal));
    }
  }, [itemsTotal]);

  const balance = Math.max(0, (Number(totalSold) || 0) - (Number(amountPaid) || 0));
  const waNumber = invoiceWhatsAppNumber(customerPhone);
  // Invoices/receipts go out whether or not anything is owed — a fully paid
  // receipt is still a customer touchpoint worth documenting.
  const canSend = Boolean(customerName.trim() && waNumber.length >= 11 && (Number(totalSold) || 0) > 0);
  const canCreateTrade = canSend && balance > 0;

  function recordSentDocument(channel: "PDF" | "WHATSAPP") {
    onDocumentSent?.({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim() || undefined,
      customerEmail: customerEmail.trim() || undefined,
      items: items
        .filter((i) => i.description)
        .map((i) => ({ description: i.description, quantity: i.quantity, unitCost: i.unitCost })),
      totalSold: Number(totalSold) || 0,
      amountPaid: Number(amountPaid) || 0,
      channel,
      fromScan: Boolean(imageUri)
    });
  }

  // Coming from the Customers screen: pre-fill the customer and jump
  // straight to the form — same nonce pattern the trade-credit prefill uses.
  useEffect(() => {
    if (!prefillCustomer) return;
    setCustomerName(prefillCustomer.name);
    setCustomerPhone(prefillCustomer.phone);
    setCustomerEmail(prefillCustomer.email);
    setMode("manual");
  }, [prefillCustomer?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!prefillDocument) return;
    const doc = prefillDocument.document;
    setCustomerName(doc.customerName);
    setCustomerPhone(doc.customerPhone ?? "");
    setCustomerEmail(doc.customerEmail ?? "");
    setItems(
      doc.items.length > 0
        ? doc.items.map((item) => newInvoiceItem(item.description, item.quantity ?? "", item.unitCost ?? ""))
        : [newInvoiceItem("Document total", "1", String(doc.totalSold))]
    );
    setTotalSold(String(doc.totalSold));
    setAmountPaid(doc.amountPaid > 0 ? String(doc.amountPaid) : "");
    setImageUri(null);
    setFeedback(`Loaded ${doc.kind === "INVOICE" ? "invoice" : "receipt"} for ${doc.customerName}. Review and send.`);
    setMode("manual");
  }, [prefillDocument?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps

  // Photo is kept as a visual reference; the trader fills the details below.
  // Automatic text detection (OCR) needs a native build and will be added as a
  // separate step — see docs. For now we go straight to the review form.
  function useCapturedPhoto() {
    setFeedback("📸 Photo saved. Now fill in the customer and amount details below.");
    setMode("review");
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
      useCapturedPhoto();
    }
  }

  async function pickFromGallery() {
    const result = await ImagePicker.launchImageLibraryAsync({ quality: 0.6 });
    if (!result.canceled && result.assets[0]) {
      setImageUri(result.assets[0].uri);
      useCapturedPhoto();
    }
  }

  function updateItem(id: string, patch: Partial<InvoiceItem>) {
    setItems((c) => c.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  function updateItemDescription(id: string, description: string) {
    const catalogItem = catalogItems.find((item) => item.name.toLowerCase() === description.trim().toLowerCase());
    setItems((current) =>
      current.map((item) =>
        item.id === id
          ? {
              ...item,
              description,
              unitCost: catalogItem?.unitPrice && !item.unitCost ? String(catalogItem.unitPrice) : item.unitCost
            }
          : item
      )
    );
  }

  function removeItem(id: string) {
    setItems((c) => c.length > 1 ? c.filter((i) => i.id !== id) : c);
  }

  async function generateAndSendPDF() {
    if (!canSend) {
      setFeedback("Customer name, phone, and total amount are required.");
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const html = buildInvoiceHtml({
        businessName: initialBusinessName,
        businessVerified,
        logo: businessLogo,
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
      recordSentDocument("PDF");
      if (balance > 0) {
        // Unpaid balance → hand off to trade credit so the debt is tracked.
        await createTradeCredit();
      } else {
        setFeedback(`Receipt sent. ${customerName} saved to your customers.`);
        resetForm();
      }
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
      .join(", ") || "goods/services sold";
    onSetupTradeCredit({
      buyerPhone: customerPhone,
      creditAmount: String(balance),
      goodsDescription: itemDescriptions,
    });
    resetForm();
  }

  function sendWhatsAppDirect() {
    if (!canSend) {
      setFeedback("Customer name, phone, and total amount are required.");
      return;
    }
    const msg =
      balance > 0
        ? `${customerName}, you have a balance of NGN ${balance.toLocaleString()} for goods/services supplied. Please arrange payment.`
        : `${customerName}, thank you for your payment of NGN ${(Number(totalSold) || 0).toLocaleString()} — paid in full. We look forward to serving you again.`;
    const url = `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
    Linking.openURL(url);
    recordSentDocument("WHATSAPP");
    if (balance > 0) {
      createTradeCredit();
    } else {
      setFeedback(`Message sent. ${customerName} saved to your customers.`);
      resetForm();
    }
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

          <DocumentHistory
            documents={sentDocuments}
            onResend={(doc) => {
              // Load a copy into the form. The sent document remains locked;
              // edits here create a new send record.
              setCustomerName(doc.customerName);
              setCustomerPhone(doc.customerPhone ?? "");
              setCustomerEmail(doc.customerEmail ?? "");
              setItems(
                doc.items.length > 0
                  ? doc.items.map((item) => newInvoiceItem(item.description, item.quantity ?? "", item.unitCost ?? ""))
                  : [newInvoiceItem()]
              );
              setTotalSold(String(doc.totalSold));
              setAmountPaid(doc.amountPaid > 0 ? String(doc.amountPaid) : "");
              setImageUri(null);
              setFeedback(`Loaded ${doc.kind === "INVOICE" ? "invoice" : "receipt"} for ${doc.customerName}. Review and send.`);
              setMode("manual");
            }}
          />
        </View>
      ) : null}

      {/* SCAN MODE: Photo capture + OCR extraction */}
      {mode === "scan" || mode === "review" ? (
        <View>
          {imageUri ? (
            <View style={styles.invoiceCapturePreview}>
              <Image source={{ uri: imageUri }} style={styles.invoiceCaptureImage} />
              <View style={styles.invoiceCaptureActions}>
                <Pressable onPress={captureFromCamera} style={styles.invoiceCaptureAction}>
                  <Text style={styles.invoiceCaptureActionText}>📷 Retake</Text>
                </Pressable>
                <Pressable onPress={pickFromGallery} style={styles.invoiceCaptureAction}>
                  <Text style={styles.invoiceCaptureActionText}>📁 Choose</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.invoiceScanCard}>
              <Text style={styles.invoiceScanIcon}>📷</Text>
              <Text style={styles.invoiceScanTitle}>Snap the receipt/invoice</Text>
              <Text style={styles.invoiceScanHint}>Keep a photo of the paper for your records, then fill in the details below.</Text>
              <View style={styles.invoiceCaptureActions}>
                <Pressable onPress={captureFromCamera} style={styles.invoiceScanPrimary}>
                  <Text style={styles.invoiceScanPrimaryText}>📷  Take photo</Text>
                </Pressable>
                <Pressable onPress={pickFromGallery} style={styles.invoiceScanSecondary}>
                  <Text style={styles.invoiceScanSecondaryText}>Upload file</Text>
                </Pressable>
              </View>
            </View>
          )}

          {feedback ? <AlertBanner title="Next" body={feedback} tone="info" /> : null}
        </View>
      ) : null}

      {/* MANUAL/REVIEW MODE: Full form (scan path OR manual path) */}
      {(mode === "manual" || mode === "review") && (
        <View>
          <View style={styles.card}>
            <Text style={styles.cardKicker}>Customer information</Text>
            {savedCustomers.length > 0 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8, paddingBottom: 10 }}
              >
                {savedCustomers.slice(0, 8).map((customer) => (
                  <Pressable
                    accessibilityRole="button"
                    key={customer.id}
                    onPress={() => {
                      setCustomerName(customer.name);
                      setCustomerPhone(customer.phone);
                      setCustomerEmail(customer.email ?? "");
                    }}
                    style={styles.lendingFilterPill}
                  >
                    <Text style={styles.lendingFilterPillText}>{customer.name}</Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
            <Field label="Customer name" onChangeText={setCustomerName} value={customerName} />
            <Field
              keyboardType="phone-pad"
              label="WhatsApp phone"
              onChangeText={setCustomerPhone}
              placeholder="0803 123 4567"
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
            {catalogItems.length > 0 ? (
              <Text style={styles.catalogHint}>Start typing to match your saved products.</Text>
            ) : null}
            {items.map((item) => {
              // Type-ahead: while a row is focused and has text, show the saved
              // products whose name contains it, tap to fill name + price.
              const query = item.description.trim().toLowerCase();
              const suggestions =
                focusedItemId === item.id && query.length >= 1
                  ? catalogItems
                      .filter((c) => c.name.toLowerCase().includes(query) && c.name.toLowerCase() !== query)
                      .slice(0, 6)
                  : [];
              return (
              <View key={item.id}>
              <View style={styles.invoiceItemRow}>
                <TextInput
                  onChangeText={(text) => updateItemDescription(item.id, text)}
                  onFocus={() => setFocusedItemId(item.id)}
                  onBlur={() => setTimeout(() => setFocusedItemId((cur) => (cur === item.id ? null : cur)), 150)}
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
              {suggestions.length > 0 ? (
                <View style={styles.catalogSuggestions}>
                  {suggestions.map((c) => (
                    <Pressable
                      accessibilityRole="button"
                      key={c.id}
                      onPress={() => {
                        // Fill THIS row (it already has the partial text), not the
                        // first empty one.
                        setItems((current) =>
                          current.map((it) =>
                            it.id === item.id
                              ? { ...it, description: c.name, unitCost: c.unitPrice ? String(c.unitPrice) : it.unitCost }
                              : it
                          )
                        );
                        setFocusedItemId(null);
                      }}
                      style={styles.catalogSuggestionRow}
                    >
                      <Text style={styles.catalogSuggestionName}>{c.name}</Text>
                      {c.unitPrice ? (
                        <Text style={styles.catalogSuggestionPrice}>NGN {c.unitPrice.toLocaleString()}</Text>
                      ) : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}
              </View>
              );
            })}
            <Pressable onPress={() => setItems((c) => [...c, newInvoiceItem()])}>
              <Text style={styles.invoiceAddItem}>+ Add item</Text>
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardKicker}>Amount summary</Text>
            <Field
              keyboardType="default"
              label={itemsTotal > 0 ? "Total sold (NGN) — auto from items" : "Total sold (NGN)"}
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
              disabled={!canSend || busy}
              onPress={generateAndSendPDF}
              style={[styles.invoiceActionButton, !canSend && styles.buttonDisabled]}
            >
              {busy ? (
                <ActivityIndicator color={theme.onPrimary} />
              ) : (
                <Text style={styles.invoiceActionButtonText}>📄 Generate & Share</Text>
              )}
            </Pressable>
            <Pressable
              disabled={!canSend}
              onPress={sendWhatsAppDirect}
              style={[styles.invoiceActionSecondary, !canSend && styles.buttonDisabled]}
            >
              <Text style={[styles.invoiceActionSecondaryText, !canSend && { opacity: 0.5 }]}>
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
  onCancel,
  onEvaluate,
  onPropose,
  onReminder,
  onRepay,
  onRespond,
  isProposing,
  prefill,
  repaymentAmount,
  setRepaymentAmount,
}: {
  agreements: TradeCreditAgreementsMineListResponse["agreements"];
  currentUserId: string;
  onCancel: (agreementId: string) => void;
  onEvaluate: (agreementId: string) => void;
  onPropose: (payload: ProposeTradeCreditPayload) => Promise<PublicTradeCreditAgreement | undefined>;
  onReminder: (agreementId: string) => void;
  onRepay: (agreementId: string) => void;
  onRespond: (agreementId: string, status: "ACCEPTED" | "DECLINED") => void;
  isProposing: boolean;
  prefill?: TradeCreditPrefill | null;
  repaymentAmount: string;
  setRepaymentAmount: (value: string) => void;
}) {
  type Filter = "all" | "active";
  const [filter, setFilter] = useState<Filter>("all");
  const [proposeOpen, setProposeOpen] = useState(false);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerName, setBuyerName] = useState("");
  const [goodsDescription, setGoodsDescription] = useState("");
  const [agreementType, setAgreementType] = useState<"GOODS" | "SERVICE">("GOODS");
  const [slaSummary, setSlaSummary] = useState("");
  const [creditAmount, setCreditAmount] = useState("50000");
  const [dueAt, setDueAt] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [whatsappOptIn, setWhatsappOptIn] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [agreementExecuted, setAgreementExecuted] = useState(false);
  const [createdAgreement, setCreatedAgreement] = useState<PublicTradeCreditAgreement | null>(null);
  const [selectedAgreementId, setSelectedAgreementId] = useState<string | null>(null);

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
    if (!buyerEmail.trim() && !buyerPhone.trim()) {
      setFormError("Buyer phone or Assist email is required.");
      return;
    }
    if (!buyerEmail.trim() && buyerName.trim().length < 2) {
      setFormError("Enter the buyer's name when creating a phone-only invite.");
      return;
    }
    if (!goodsDescription.trim() || !dueAt.trim() || !Number.isFinite(amount) || amount < 1000) {
      setFormError("Goods description, due date and an amount of at least NGN 1,000 are required.");
      return;
    }
    if (agreementType === "SERVICE" && slaSummary.trim().length < 5) {
      setFormError("Add a short SLA for this service agreement.");
      return;
    }
    try {
      const created = await onPropose({
        buyerEmail: buyerEmail.trim() || undefined,
        buyerName: buyerName.trim() || undefined,
        goodsDescription: goodsDescription.trim(),
        agreementType,
        slaSummary: agreementType === "SERVICE" ? slaSummary.trim() : undefined,
        governingLawCountry: "NG",
        creditAmount: amount,
        dueAt: dueAt.trim(),
        buyerPhone: buyerPhone.trim() || undefined,
        buyerWhatsappOptIn: buyerPhone.trim() ? whatsappOptIn : undefined,
      });
      setCreatedAgreement(created ?? null);
      setSelectedAgreementId(created?.id ?? null);
      setProposeOpen(false);
      setBuyerEmail("");
      setBuyerName("");
      setGoodsDescription("");
      setAgreementType("GOODS");
      setSlaSummary("");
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
    if (filter === "all") return true;
    if (filter === "active") return a.status === "ACTIVE" || a.status === "PROPOSED";
    return true;
  });
  const selectedAgreement = selectedAgreementId ? agreements.find((agreement) => agreement.id === selectedAgreementId) ?? null : null;

  function statusPalette(status: string): { color: string; label: string } {
    if (status === "COMPLETED") return { color: theme.success, label: "Completed" };
    if (status === "ACTIVE") return { color: theme.primary, label: "Active" };
    if (status === "PROPOSED") return { color: theme.warning, label: "Proposed" };
    if (status === "DEFAULTED") return { color: theme.danger, label: "Defaulted" };
    return { color: theme.onSurfaceVariant, label: status };
  }

  const createdWaNumber = createdAgreement?.buyerPhone ? invoiceWhatsAppNumber(createdAgreement.buyerPhone) : "";
  const createdAgreementPdfUrl = createdAgreement ? webAppUrl(`/trade-credit/${createdAgreement.id}/pdf`) : "";
  const createdInviteUrl =
    createdAgreement && createdWaNumber.length >= 11
      ? `https://wa.me/${createdWaNumber}?text=${encodeURIComponent(
          `A trade agreement has been prepared for NGN ${createdAgreement.creditAmount.toLocaleString()} covering ${createdAgreement.goodsDescription}. Due date: ${new Date(createdAgreement.dueAt).toLocaleDateString()}.\n\nOpen the PDF: ${webAppUrl(`/trade-credit/${createdAgreement.id}/pdf`)}\nReview and accept here: ${webAppUrl(`/trade-credit/${createdAgreement.id}`)}`
        )}`
      : "";

  const proposalForm = (
    <View style={styles.tradeCreateMobileCard}>
      <View style={styles.cardHeader}>
        <View style={{ flex: 1 }}>
          <Text style={styles.tradeCreateKicker}>New agreement</Text>
          <Text style={styles.tradeCreateTitle}>Create trade credit</Text>
        </View>
        <Pressable accessibilityRole="button" onPress={() => setProposeOpen(false)} style={styles.walletActionClose}>
          <Text style={styles.walletActionCloseText}>✕</Text>
        </Pressable>
      </View>

      <Field
        keyboardType="email-address"
        label="Buyer Assist email (optional)"
        onChangeText={setBuyerEmail}
        value={buyerEmail}
      />
      <Field
        label="Customer name (if they're not on Assist)"
        onChangeText={setBuyerName}
        value={buyerName}
      />
      <View style={styles.tradeCreateFieldRow}>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAgreementType("GOODS")}
          style={[styles.tradeToggleCard, { flex: 1 }, agreementType === "GOODS" && styles.tradeToggleCardActive]}
        >
          <View>
            <Text style={styles.tradeToggleTitle}>Goods</Text>
            <Text style={styles.tradeToggleBody}>Stock or products</Text>
          </View>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setAgreementType("SERVICE")}
          style={[styles.tradeToggleCard, { flex: 1 }, agreementType === "SERVICE" && styles.tradeToggleCardActive]}
        >
          <View>
            <Text style={styles.tradeToggleTitle}>Service</Text>
            <Text style={styles.tradeToggleBody}>Include SLA</Text>
          </View>
        </Pressable>
      </View>
      <Field label="What you sold (goods or services)" onChangeText={setGoodsDescription} value={goodsDescription} />
      {agreementType === "SERVICE" ? (
        <Field
          label="Service level agreement"
          onChangeText={setSlaSummary}
          placeholder="Scope, timeline, support window"
          value={slaSummary}
        />
      ) : null}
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
          <Text style={styles.tradeToggleBody}>Prepare a buyer notice after creation</Text>
        </View>
        <Text style={styles.tradeToggleState}>{whatsappOptIn ? "On" : "Off"}</Text>
      </Pressable>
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
          <Text style={styles.primaryButtonText}>Generate agreement</Text>
        )}
      </Pressable>
    </View>
  );

  return (
    <View>
      <SuccessModal
        visible={agreementExecuted}
        onClose={() => setAgreementExecuted(false)}
        kicker="Agreement recorded"
        title="Trade agreement generated"
        body="The agreement has been recorded. Share the notice with the buyer so they can review and accept it."
      >
        {createdInviteUrl ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(createdInviteUrl)}
            style={styles.successButton}
          >
            <Text style={styles.successButtonText}>Send WhatsApp notice</Text>
          </Pressable>
        ) : null}
        {createdAgreementPdfUrl ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(createdAgreementPdfUrl)}
            style={styles.successButton}
          >
            <Text style={styles.successButtonText}>Open agreement PDF</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => setAgreementExecuted(false)} style={styles.successButtonGhost}>
          <Text style={styles.successButtonGhostText}>Done</Text>
        </Pressable>
      </SuccessModal>

      {/* Quick stats: receivable vs payable, per audit recommendation */}
      <View style={[styles.lendingSummaryRow, { marginBottom: 14 }]}>
        <View style={styles.lendingSummaryCard}>
          <Text style={styles.lendingSummaryEyebrow}>RECEIVABLE</Text>
          <Text style={styles.lendingSummarySub}>Money owed to you</Text>
          <Text style={styles.lendingSummaryValue}>₦{stats.receivable.toLocaleString()}</Text>
        </View>
        <View style={styles.lendingSummaryCard}>
          <Text style={styles.lendingSummaryEyebrow}>PAYABLE</Text>
          <Text style={styles.lendingSummarySub}>Money you owe</Text>
          <Text style={styles.lendingSummaryValue}>₦{stats.payable.toLocaleString()}</Text>
        </View>
      </View>

      <View style={styles.tradeCreditListToolbar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tradeCreditToolbarFilters}
          contentContainerStyle={styles.lendingFiltersContent}
        >
          {(
            [
              ["all", "All"],
              ["active", "Active"],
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
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setFormError(null);
            setProposeOpen(true);
          }}
          style={styles.tradeCreditCreateButton}
        >
          <Text style={styles.tradeCreditCreateButtonIcon}>+</Text>
          <Text style={styles.tradeCreditCreateButtonText}>Generate agreement</Text>
        </Pressable>
      </View>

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
            <Pressable
              accessibilityRole="button"
              key={agreement.id}
              onPress={() => setSelectedAgreementId(agreement.id)}
              style={styles.lendingCard}
            >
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

                {!isSupplier && agreement.status === "PROPOSED" ? (
                  <View style={styles.lendingCardActions}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isProposing}
                      onPress={() => onRespond(agreement.id, "ACCEPTED")}
                      style={[styles.lendingActionPrimary, isProposing && styles.buttonDisabled]}
                    >
                      <Text style={styles.lendingActionPrimaryText}>Accept</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isProposing}
                      onPress={() => onRespond(agreement.id, "DECLINED")}
                      style={[styles.lendingActionGhost, isProposing && styles.buttonDisabled]}
                    >
                      <Text style={styles.lendingActionGhostText}>Decline</Text>
                    </Pressable>
                  </View>
                ) : null}
                {isSupplier && agreement.status === "PROPOSED" ? (
                  <View style={[styles.lendingCardActions, { marginTop: 12 }]}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isProposing}
                      onPress={() => onCancel(agreement.id)}
                      style={[styles.lendingActionGhost, isProposing && styles.buttonDisabled]}
                    >
                      <Text style={styles.lendingActionGhostText}>Cancel proposal</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={isProposing}
                      onPress={() => onReminder(agreement.id)}
                      style={[styles.lendingActionGhost, isProposing && styles.buttonDisabled]}
                    >
                      <Text style={styles.lendingActionGhostText}>Reminder</Text>
                    </Pressable>
                  </View>
                ) : null}
                {isSupplier && agreement.status !== "PROPOSED" && agreement.status !== "COMPLETED" && agreement.status !== "CANCELLED" ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={isProposing}
                    onPress={() => onReminder(agreement.id)}
                    style={[styles.lendingActionGhost, { marginTop: 12 }, isProposing && styles.buttonDisabled]}
                  >
                    <Text style={styles.lendingActionGhostText}>Reminder</Text>
                  </Pressable>
                ) : null}
                {!isSupplier && agreement.status === "ACTIVE" ? (
                  <View style={{ marginTop: 12, gap: 8 }}>
                    <Field
                      keyboardType="phone-pad"
                      label="Repayment amount"
                      onChangeText={setRepaymentAmount}
                      value={repaymentAmount}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={isProposing || !repaymentAmount}
                      onPress={() => onRepay(agreement.id)}
                      style={[styles.lendingActionPrimary, (isProposing || !repaymentAmount) && styles.buttonDisabled]}
                    >
                      <Text style={styles.lendingActionPrimaryText}>Make repayment</Text>
                    </Pressable>
                  </View>
                ) : null}
                {isSupplier && isOverdue && agreement.status === "ACTIVE" ? (
                  <Pressable
                    accessibilityRole="button"
                    disabled={isProposing}
                    onPress={() => onEvaluate(agreement.id)}
                    style={[styles.lendingActionGhost, { marginTop: 12 }, isProposing && styles.buttonDisabled]}
                  >
                    <Text style={styles.lendingActionGhostText}>Evaluate overdue</Text>
                  </Pressable>
                ) : null}
              </View>
            </Pressable>
          );
        })
      )}

      <Modal
        animationType="fade"
        onRequestClose={() => setSelectedAgreementId(null)}
        transparent
        visible={Boolean(selectedAgreement)}
      >
        <View style={styles.tradeReviewModalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setSelectedAgreementId(null)} />
          {selectedAgreement ? (
            <ScrollView
              contentContainerStyle={styles.tradeReviewModalScrollContent}
              keyboardShouldPersistTaps="handled"
              style={styles.tradeReviewModalScroll}
            >
            <View style={styles.tradeReviewModalCard}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tradeCreateKicker}>Agreement review</Text>
                  <Text style={styles.tradeCreateTitle}>{selectedAgreement.goodsDescription || "Trade credit"}</Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => setSelectedAgreementId(null)} style={styles.walletActionClose}>
                  <Text style={styles.walletActionCloseText}>✕</Text>
                </Pressable>
              </View>
              <View style={styles.tradeReviewGrid}>
                <View style={styles.tradeReviewCell}>
                  <Text style={styles.tradeSuccessMobileLabel}>Amount</Text>
                  <Text style={styles.tradeSuccessMobileValue}>₦{selectedAgreement.creditAmount.toLocaleString()}</Text>
                </View>
                <View style={styles.tradeReviewCell}>
                  <Text style={styles.tradeSuccessMobileLabel}>Outstanding</Text>
                  <Text style={styles.tradeSuccessMobileValue}>₦{selectedAgreement.outstanding.toLocaleString()}</Text>
                </View>
                <View style={styles.tradeReviewCell}>
                  <Text style={styles.tradeSuccessMobileLabel}>Due date</Text>
                  <Text style={styles.tradeSuccessMobileValue}>{new Date(selectedAgreement.dueAt).toLocaleDateString()}</Text>
                </View>
                <View style={styles.tradeReviewCell}>
                  <Text style={styles.tradeSuccessMobileLabel}>Status</Text>
                  <Text style={styles.tradeSuccessMobileValue}>{selectedAgreement.status}</Text>
                </View>
              </View>
              <Text style={styles.tradeCreateBody}>
                Reference {selectedAgreement.id.slice(0, 8).toUpperCase()} ·{" "}
                {selectedAgreement.supplierId === currentUserId ? "You are supplying this trade credit." : "You are buying on this trade credit."}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => Linking.openURL(webAppUrl(`/trade-credit/${selectedAgreement.id}/pdf`))}
                style={[styles.lendingActionGhost, { marginBottom: 10 }]}
              >
                <Text style={styles.lendingActionGhostText}>Open agreement PDF</Text>
              </Pressable>
              {selectedAgreement.supplierId === currentUserId &&
              selectedAgreement.status !== "COMPLETED" &&
              selectedAgreement.status !== "CANCELLED" ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={isProposing}
                  onPress={() => {
                    const waNumber = selectedAgreement.buyerPhone
                      ? invoiceWhatsAppNumber(selectedAgreement.buyerPhone)
                      : "";
                    if (waNumber.length >= 11) {
                      const message = `Friendly reminder: your balance of NGN ${selectedAgreement.outstanding.toLocaleString()} for ${selectedAgreement.goodsDescription} is due by ${new Date(selectedAgreement.dueAt).toLocaleDateString()}.\n\nView the agreement: ${webAppUrl(`/trade-credit/${selectedAgreement.id}/pdf`)}`;
                      Linking.openURL(`https://wa.me/${waNumber}?text=${encodeURIComponent(message)}`);
                    }
                    onReminder(selectedAgreement.id);
                    setSelectedAgreementId(null);
                  }}
                  style={[styles.lendingActionPrimary, isProposing && styles.buttonDisabled]}
                >
                  <Text style={styles.lendingActionPrimaryText}>
                    {selectedAgreement.buyerPhone ? "Send reminder on WhatsApp" : "Log reminder"}
                  </Text>
                </Pressable>
              ) : null}
            </View>
            </ScrollView>
          ) : null}
        </View>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={() => setProposeOpen(false)}
        transparent
        visible={proposeOpen}
      >
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.tradeCreateModalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setProposeOpen(false)} />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.tradeCreateModalSheet}
            contentContainerStyle={styles.tradeCreateModalContent}
          >
            {proposalForm}
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
          const isAgreementPay =
            label.includes("Rent") ||
            label.includes("Installment") ||
            label.includes("Salary") ||
            label.includes("Service") ||
            label.includes("Agreement");
          const tone: CatTone = label.startsWith("Deposit")
            ? "deposit"
            : label.startsWith("Withdrawal")
            ? "withdrawal"
            : label.includes("Payout")
            ? "payout"
            : label.includes("Recovery")
            ? "recovery"
            : isAgreementPay
            ? "trade"
            : label.includes("P2P") || label.includes("Lending") || label.includes("Loan")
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
            : label.includes("Rent")
            ? "⌂"
            : label.includes("Installment")
            ? "▤"
            : label.includes("Salary")
            ? "₦"
            : label.includes("Service")
            ? "◫"
            : label.includes("Agreement")
            ? "↔"
            : label.includes("P2P") || label.includes("Lending") || label.includes("Loan")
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
    title: "What is your Trust Profile?",
    body: "Your Trust Profile carries your Financial Trust — a 0–1000 score reflecting how reliably you take part in financial commitments on Assist: paying on time, contributing to groups, completing identity checks, and completing the deals you provide to others. It is a portable reputation you build yourself and can confidently share.",
  },
  {
    id: "how",
    title: "How is it calculated?",
    body: "Everyone starts at 300 and earns up to 700 more across five parts: identity verification, payment & deal history, community participation, platform activity, and bank connection. Every transaction scores both sides — you earn for paying on time AND for completing the deals you provide. A confidence rating shows how much real activity we have observed.",
  },
  {
    id: "increase",
    title: "How do I increase my score?",
    body: "Complete the next verification level. Pay contributions and agreements on time, every time. Complete the deals you provide — as a lender, landlord, service provider, or supplier — and see them settled. Stay in your groups long term. Accept vouching requests from people who know you.",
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
      <Text style={styles.trustExplainerHeading}>Understanding your Trust Profile</Text>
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

  const tierLabel = verificationTierCopy[user.verificationLevel]?.label ?? "Foundation";

  return (
    <View style={styles.dashHeroCard}>
      <View style={styles.dashHeroTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.dashHeroEyebrow}>YOUR TRUST STANDING</Text>
          <Text style={styles.dashHeroGreeting}>{tierLabel}</Text>
          <View style={styles.dashTierRow}>
            <View style={[styles.dashTierDot, { backgroundColor: identityVerified ? theme.success : theme.warning }]} />
            <Text style={styles.dashTierText}>{identityVerified ? "Verified profile" : "Verification pending"}</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("trust")} style={styles.dashScoreBadge}>
          <Text style={styles.dashScoreValue}>{assistScore?.score.score ?? "--"}</Text>
          <Text style={styles.dashScoreLabel}>Trust Profile</Text>
        </Pressable>
      </View>

      <View style={styles.dashStatRow}>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("groups")} style={styles.dashStatTile}>
          <Text style={styles.dashStatValue}>{activeGroups.length}</Text>
          <Text style={styles.dashStatLabel}>Active groups</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("account")} style={styles.dashStatTile}>
          <Text style={[styles.dashStatValue, pendingCount > 0 && { color: theme.warning }]}>{pendingCount}</Text>
          <Text style={styles.dashStatLabel}>Pending</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("trust")} style={styles.dashStatTile}>
          <Text style={[styles.dashStatValue, { color: identityVerified ? theme.success : theme.warning }]}>
            {identityVerified ? "✓" : "!"}
          </Text>
          <Text style={styles.dashStatLabel}>{identityVerified ? "Verified" : "Verify"}</Text>
        </Pressable>
      </View>

      {!identityVerified ? (
        <Pressable accessibilityRole="button" onPress={() => onNavigate("trust")} style={styles.dashVerifyNudge}>
          <Text style={styles.dashVerifyNudgeText}>Complete verification to raise your trust score →</Text>
        </Pressable>
      ) : activeGroups[0] ? (
        <Pressable accessibilityRole="button" onPress={() => onNavigate("groups")} style={styles.dashGroupHint}>
          <Text style={styles.dashGroupHintText} numberOfLines={1}>
            Active: {activeGroups[0].name}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function BusinessDashboardCard({
  agreements,
  assistScore,
  onNavigate,
  user,
  userId,
  identityVerified,
  bankLinked,
  onLinkBank
}: {
  agreements: TradeCreditAgreementsMineListResponse["agreements"];
  assistScore: AssistScoreResponse | null;
  onNavigate: (tab: MobileTab) => void;
  user: LoginResponse["user"];
  userId: string;
  identityVerified: boolean;
  bankLinked: boolean;
  onLinkBank: () => void;
}) {
  const score = assistScore?.score.score ?? 300;
  const tier = score >= 600 ? 2 : 1;
  const debtors = groupIntoDebtors(agreements, userId);
  const overdueTotal = debtors.reduce((total, debtor) => total + debtor.overdueAmount, 0);

  // Receivables = money currently owed on OPEN debts only (the same open
  // agreements the Debtor Book shows). Declined/cancelled proposals never
  // count, and completed ones stopped counting when they were settled.
  const openReceivables = debtors.reduce((total, debtor) => total + debtor.outstanding, 0);
  const now = new Date();
  const monthlyVolume = agreements.reduce((total, agreement) => {
    if (agreement.supplierId !== userId) return total;
    if (agreement.status === "DECLINED" || agreement.status === "CANCELLED") return total;
    const createdDate = new Date(agreement.createdAt);
    return createdDate.getMonth() === now.getMonth() && createdDate.getFullYear() === now.getFullYear()
      ? total + agreement.creditAmount
      : total;
  }, 0);

  const topDebtor = debtors[0] ?? null;
  const topDebtorShare =
    topDebtor && openReceivables > 0 ? Math.min(100, Math.round((topDebtor.outstanding / openReceivables) * 100)) : 0;

  return (
    <View style={styles.businessDashboard}>
      {!identityVerified ? (
        <View style={styles.businessAlert}>
          <Text style={styles.businessAlertIcon}>!</Text>
          <View style={styles.businessAlertCopy}>
            <Text style={styles.businessAlertTitle}>Verification pending</Text>
            <Text style={styles.businessAlertBody}>Complete KYC to increase your trade limits.</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => onNavigate("trust")} style={styles.businessAlertButton}>
            <Text style={styles.businessAlertButtonText}>Verify</Text>
          </Pressable>
        </View>
      ) : null}

      <BankLinkCard linked={bankLinked} onLink={onLinkBank} />

      <View style={styles.businessMetricCard}>
        <Text style={styles.cardKicker}>Owed to you now</Text>
        <View style={styles.businessMetricRow}>
          <Text style={styles.businessMetricValue}>₦{openReceivables.toLocaleString()}</Text>
          <Text style={styles.businessGain}>
            {debtors.length} debtor{debtors.length === 1 ? "" : "s"}
          </Text>
        </View>
        {topDebtor ? (
          <View style={styles.businessDebtorSummary}>
            <View style={styles.businessDebtorSummaryRow}>
              <Text numberOfLines={1} style={styles.businessDebtorName}>
                {topDebtor.name}
              </Text>
              <Text style={styles.businessDebtorAmount}>₦{topDebtor.outstanding.toLocaleString()}</Text>
            </View>
            <View style={styles.businessDebtTrack}>
              <View style={[styles.businessDebtFill, { width: `${topDebtorShare}%` }]} />
            </View>
            <Text style={styles.businessDebtorHint}>
              Largest open debtor · {topDebtorShare}% of receivables
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.businessMetricGrid}>
        <View style={styles.businessMetricSmall}>
          <Text style={styles.cardKicker}>Overdue</Text>
          <Text style={[styles.businessMetricValue, overdueTotal > 0 && { color: theme.danger }]}>
            ₦{overdueTotal.toLocaleString()}
          </Text>
          <Text style={[styles.businessChip, overdueTotal > 0 && { color: theme.danger }]}>
            {overdueTotal > 0 ? "Needs chasing" : "On track"}
          </Text>
        </View>
        <View style={styles.businessMetricSmall}>
          <Text style={styles.cardKicker}>Credit sales this month</Text>
          <Text style={styles.businessMetricValue}>₦{monthlyVolume.toLocaleString()}</Text>
          <Text style={styles.businessChip}>Level {tier}</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <View style={styles.dashboardActionGrid}>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("invoice")} style={styles.dashboardActionPrimary}>
          <Text style={styles.dashboardActionPrimaryText}>Send Invoice</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("tradecredit")} style={styles.dashboardAction}>
          <Text style={styles.dashboardActionText}>New Trade Agreement</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" onPress={() => onNavigate("debtors")} style={styles.businessSearchButton}>
        <Text style={styles.businessSearchButtonText}>Open Debtor Book</Text>
      </Pressable>

      <TopDebtorsPreview debtors={debtors} onNavigate={onNavigate} />

      <View style={styles.growthToolkit}>
        <Text style={styles.growthTitle}>Your business trust level</Text>
        <Text style={styles.growthBody}>
          Every sale you record and every debt collected on time grows your trust score. A higher score helps you get
          bigger supplier credit and loans.
        </Text>
        <View style={styles.growthLevelCard}>
          <Text style={styles.cardKicker}>Trust Profile</Text>
          <Text style={styles.businessChip}>Level {tier}</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.max(8, Math.min(100, (score / 1000) * 100))}%` }]} />
          </View>
          <Text style={styles.emptyText}>{score} Financial Trust points</Text>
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


function TopDebtorsPreview({
  debtors,
  onNavigate
}: {
  debtors: ReturnType<typeof groupIntoDebtors>;
  onNavigate: (tab: MobileTab) => void;
}) {
  const top = debtors.slice(0, 3);
  if (top.length === 0) {
    return null;
  }

  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.sectionTitle}>Top debtors</Text>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("debtors")}>
          <Text style={styles.textButton}>View all</Text>
        </Pressable>
      </View>
      {top.map((debtor) => {
        const overdue = debtor.daysOverdue > 0;
        const initials = debtor.name
          .split(" ")
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0].toUpperCase())
          .join("");
        return (
          <Pressable
            accessibilityRole="button"
            key={debtor.buyerId}
            onPress={() => onNavigate("debtors")}
            style={styles.transactionRow}
          >
            <View style={styles.transactionIcon}>
              <Text style={styles.transactionIconText}>{initials}</Text>
            </View>
            <View style={styles.transactionDetails}>
              <Text style={styles.transactionTitle}>{debtor.name}</Text>
              <Text style={[styles.transactionMeta, overdue && { color: theme.danger }]}>
                {overdue ? `${debtor.daysOverdue}d overdue` : `Due ${debtor.nextDueAt.toLocaleDateString()}`}
              </Text>
            </View>
            <View style={styles.transactionAmountColumn}>
              <Text style={styles.transactionAmountDebit}>₦{debtor.outstanding.toLocaleString()}</Text>
            </View>
          </Pressable>
        );
      })}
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
            const isAgreementPay =
              label.includes("Rent") ||
              label.includes("Installment") ||
              label.includes("Salary") ||
              label.includes("Service") ||
              label.includes("Agreement");
            const tone: CatTone = label.startsWith("Deposit")
              ? "deposit"
              : label.startsWith("Withdrawal")
              ? "withdrawal"
              : label.includes("Payout")
              ? "payout"
              : label.includes("Recovery")
              ? "recovery"
              : isAgreementPay
              ? "trade"
              : label.includes("P2P") || label.includes("Lending") || label.includes("Loan")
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
              : label.includes("Rent")
              ? "⌂"
              : label.includes("Installment")
              ? "▤"
              : label.includes("Salary")
              ? "₦"
              : label.includes("Service")
              ? "◫"
              : label.includes("Agreement")
              ? "↔"
              : label.includes("P2P") || label.includes("Lending") || label.includes("Loan")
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
  currentUserId,
  cycles,
  disabled,
  governanceProposals,
  groups,
  isInviting,
  isPaying,
  isProposing,
  isStartingGroup,
  isSubmitting,
  joinAdminFeeMode,
  joinMessage,
  lastPayment,
  onCastVote,
  onConsent,
  onInviteMember,
  onJoin,
  onNavigateTab,
  onPay,
  onProposeMemberExit,
  onProposePayoutOrder,
  onRefresh,
  onRequestJoin,
  onSelect,
  onStartGroup,
  selectedGroup,
  selectedGroupDetail,
  setJoinAdminFeeMode,
  setJoinMessage
}: {
  currentUserId: string;
  cycles: PublicContributionCycle[];
  disabled: boolean;
  governanceProposals: PublicGovernanceProposal[];
  groups: PublicGroup[];
  isInviting: boolean;
  isPaying: boolean;
  isProposing: boolean;
  isStartingGroup: boolean;
  isSubmitting: boolean;
  joinAdminFeeMode: AdminFeeMode;
  joinMessage: string;
  lastPayment: ContributionPaymentResponse | null;
  onCastVote: (proposalId: string, vote: "APPROVE" | "REJECT") => void;
  onConsent: () => void;
  onInviteMember: (email: string, message: string) => void;
  onJoin: () => void;
  onNavigateTab?: (tab: MobileTab) => void;
  onPay: (cycleId: string) => void;
  onProposeMemberExit: (targetUserId: string, reason: string) => void;
  onProposePayoutOrder: (proposedOrder: string[]) => void;
  onRefresh: () => void;
  onRequestJoin: () => void;
  onSelect: (group: PublicGroup) => void;
  onStartGroup: () => void;
  selectedGroup: PublicGroup | null;
  selectedGroupDetail: GroupDetailResponse | null;
  setJoinAdminFeeMode: (value: AdminFeeMode) => void;
  setJoinMessage: (value: string) => void;
}) {
  const pendingRequest = selectedGroupDetail?.joinRequests.find((request) => request.status === "PENDING") ?? null;
  const [detailOpen, setDetailOpen] = useState(false);
  const filteredGroups = groups;

  return (
    // Unbundled: the section header + intro sit on the page (no card chrome) and
    // each group renders as its own standalone card, instead of faint boxes
    // nested inside one big same-colored panel.
    <View style={styles.groupsSection}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Groups</Text>
          <Text style={styles.cardTitle}>
            {selectedGroup ? selectedGroup.name : "My groups"}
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

      <Text style={styles.groupsIntro}>
        You see the groups you created or were invited to. Public groups are curated by Assist.
      </Text>

      {filteredGroups.length ? (
        <View style={styles.groupList}>
          {filteredGroups.map((group) => {
            const statusColor = groupStatusTone(group.status);
            return (
              <Pressable
                accessibilityRole="button"
                key={group.id}
                onPress={() => {
                  onSelect(group);
                  setDetailOpen(true);
                }}
                style={styles.transactionRow}
              >
                <View style={[styles.catBadge, { backgroundColor: statusColor, width: 40, height: 40 }]}>
                  <Text style={{ color: "white", fontSize: 16, fontWeight: "800" }}>👥</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={styles.walletHistoryTitle}>
                    {group.name}
                  </Text>
                  <Text style={styles.walletHistoryMeta}>
                    {group.status} · ₦{group.contributionAmount.toLocaleString()}/{group.contributionFrequency.toLowerCase()}
                  </Text>
                </View>
                <Text style={styles.walletHistoryAmount}>
                  {group.memberCount}/{group.memberCap == null ? "∞" : group.memberCap}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <Text style={styles.emptyText}>You have no groups yet. Groups you create or are invited to will appear here.</Text>
      )}

      <Modal
        animationType="slide"
        onRequestClose={() => setDetailOpen(false)}
        transparent
        visible={detailOpen && Boolean(selectedGroupDetail)}
      >
        <View style={styles.groupModalBackdrop}>
          <View style={styles.groupModalCard}>
            <View style={styles.groupModalHeader}>
              <Text numberOfLines={1} style={styles.groupModalTitle}>
                {selectedGroup?.name ?? "Group details"}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setDetailOpen(false)}
                style={styles.walletActionClose}
              >
                <Text style={styles.walletActionCloseText}>✕</Text>
              </Pressable>
            </View>
            <ScrollView contentContainerStyle={styles.groupModalScrollContent} showsVerticalScrollIndicator={false}>
      {selectedGroupDetail ? (
        <View style={styles.groupDetailPanel}>
          <Text style={styles.cardKicker}>Join requirements</Text>
          <Text style={styles.groupReqHint}>Tap an unmet requirement to complete it.</Text>
          <View style={styles.groupReqChipRow}>
            {(
              [
                ["Wallet", selectedGroupDetail.requirements.walletRequired, "wallet"],
                ["Identity", selectedGroupDetail.requirements.identityVerificationRequired, "trust"],
                ["Agreed to rules", !selectedGroupDetail.currentUser.hasConsented, "consent"]
              ] as const
            ).map(([label, required, action]) => {
              // An unmet requirement is a shortcut to complete it; a met one is
              // just a status chip.
              const onPress = !required
                ? undefined
                : action === "consent"
                  ? onConsent
                  : () => {
                      setDetailOpen(false);
                      onNavigateTab?.(action);
                    };
              return (
                <Pressable
                  accessibilityRole={onPress ? "button" : undefined}
                  disabled={!onPress}
                  key={label}
                  onPress={onPress}
                  style={[styles.groupReqChip, required ? styles.groupReqChipRequired : styles.groupReqChipDone]}
                >
                  <Text style={[styles.groupReqChipText, { color: required ? theme.onWarningContainer : theme.onSuccessContainer }]}>
                    {required ? "○" : "✓"} {label}
                    {required ? "  ›" : ""}
                  </Text>
                </Pressable>
              );
            })}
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
              <View style={[styles.groupReqChip, styles.groupReqChipNeutral]}>
                <Text style={[styles.groupReqChipText, { color: theme.onSurfaceVariant }]}>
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
                    ? `Cycle ${selectedGroupDetail.cycleSummary.activeCycleNumber} · ${humanizeEnum(selectedGroupDetail.cycleSummary.activeCycleState)}`
                    : humanizeEnum(selectedGroupDetail.cycleSummary.nextAction)}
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
          {selectedGroupDetail.currentUser.isMember ? (
            <GroupWorkspace
              currentUserId={currentUserId}
              cycles={cycles}
              disabled={disabled}
              group={selectedGroupDetail.group}
              groupDetail={selectedGroupDetail}
              isInviting={isInviting}
              isPaying={isPaying}
              isProposing={isProposing}
              isStartingGroup={isStartingGroup}
              lastPayment={lastPayment}
              onCastVote={onCastVote}
              onInviteMember={onInviteMember}
              onPay={onPay}
              onProposeMemberExit={onProposeMemberExit}
              onProposePayoutOrder={onProposePayoutOrder}
              onStartGroup={onStartGroup}
              proposals={governanceProposals}
            />
          ) : null}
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
                {isSubmitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Agree to group rules</Text>}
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
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function governanceTypeLabel(type: GovernanceProposalType) {
  return type === "PAYOUT_ORDER_CHANGE" ? "Payout order change" : "Member exit vote";
}

function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

// Full "page" workspace shown inside the group modal for members: roster,
// current cycle with who-has-paid, completed cycles + who collected, voting
// (with a vote modal), and admin controls when the member is a group admin.
function GroupWorkspace({
  currentUserId,
  cycles,
  disabled,
  group,
  groupDetail,
  isInviting,
  isPaying,
  isProposing,
  isStartingGroup,
  lastPayment,
  onCastVote,
  onInviteMember,
  onPay,
  onProposeMemberExit,
  onProposePayoutOrder,
  onStartGroup,
  proposals
}: {
  currentUserId: string;
  cycles: PublicContributionCycle[];
  disabled: boolean;
  group: PublicGroup;
  groupDetail: GroupDetailResponse;
  isInviting: boolean;
  isPaying: boolean;
  isProposing: boolean;
  isStartingGroup: boolean;
  lastPayment: ContributionPaymentResponse | null;
  onCastVote: (proposalId: string, vote: "APPROVE" | "REJECT") => void;
  onInviteMember: (email: string, message: string) => void;
  onPay: (cycleId: string) => void;
  onProposeMemberExit: (targetUserId: string, reason: string) => void;
  onProposePayoutOrder: (proposedOrder: string[]) => void;
  onStartGroup: () => void;
  proposals: PublicGovernanceProposal[];
}) {
  type WsTab = "cycle" | "members" | "votes" | "admin";
  const [wsTab, setWsTab] = useState<WsTab>("cycle");
  const [voteProposalId, setVoteProposalId] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [invitePhone, setInvitePhone] = useState("");
  const [inviteMessage, setInviteMessage] = useState("");
  const [inviteShare, setInviteShare] = useState<{ email: string; phone: string } | null>(null);
  const [voteMode, setVoteMode] = useState<"none" | "exit" | "order">("none");
  const [exitTargetId, setExitTargetId] = useState<string | null>(null);
  const [exitReason, setExitReason] = useState("");
  const [payoutOrder, setPayoutOrder] = useState<PublicGroupMember[]>([]);
  const isAdmin = groupDetail.members.some((member) => member.userId === currentUserId && member.role === "ADMIN");
  const sortedCycles = [...cycles].sort((a, b) => a.cycleNumber - b.cycleNumber);
  const completedCycles = sortedCycles.filter((cycle) => cycle.state === "PAID");
  const currentCycle = sortedCycles.find((cycle) => cycle.state !== "PAID") ?? null;
  const activeProposals = proposals.filter((proposal) => proposal.state === "OPEN");
  const closedProposals = proposals.filter((proposal) => proposal.state !== "OPEN");
  const voteProposal = proposals.find((proposal) => proposal.id === voteProposalId) ?? null;
  const myVoteOnOpen = voteProposal?.votes.find((vote) => vote.userId === currentUserId) ?? null;
  const pendingRequests = groupDetail.joinRequests.filter((request) => request.status === "PENDING");
  const otherMembers = groupDetail.members.filter((member) => member.userId !== currentUserId);
  // A payout-order vote may only reorder members who are NOT yet locked to a
  // cycle — the API rejects a proposed order that isn't a permutation of these
  // remaining members. Mirror that here so the vote actually gets created
  // (otherwise it 400s and members never see a vote).
  const lockedRecipientIds = new Set(cycles.map((cycle) => cycle.recipientUserId));
  const reorderableMembers = groupDetail.members.filter((member) => !lockedRecipientIds.has(member.userId));
  const myPayment = currentCycle?.payments.find((payment) => payment.userId === currentUserId) ?? null;
  const canPayNow =
    Boolean(currentCycle) &&
    myPayment?.status !== "PAID" &&
    ["COLLECTING", "GRACE", "NEEDS_ATTENTION"].includes(currentCycle?.state ?? "");
  const canStart = group.status === "OPEN" && groupDetail.members.length >= 2 && isAdmin;

  const wsTabs: { id: WsTab; label: string; badge?: number }[] = [
    { id: "cycle", label: "Cycle" },
    { id: "members", label: "Members", badge: groupDetail.members.length },
    { id: "votes", label: "Votes", badge: activeProposals.length || undefined },
    ...(isAdmin ? [{ id: "admin" as WsTab, label: "Admin" }] : [])
  ];

  return (
    <View style={styles.workspaceWrap}>
      {/* Tabs — one concern at a time instead of a single long scroll. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.wsTabBar} contentContainerStyle={styles.wsTabBarContent}>
        {wsTabs.map((t) => (
          <Pressable key={t.id} onPress={() => setWsTab(t.id)} style={[styles.wsTab, wsTab === t.id && styles.wsTabActive]}>
            <Text style={[styles.wsTabText, wsTab === t.id && styles.wsTabTextActive]}>{t.label}</Text>
            {t.badge != null ? (
              <View style={[styles.wsTabBadge, wsTab === t.id && styles.wsTabBadgeActive]}>
                <Text style={[styles.wsTabBadgeText, wsTab === t.id && styles.wsTabBadgeTextActive]}>{t.badge}</Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>

      {/* MEMBERS */}
      {wsTab === "members" ? (
      <View style={styles.workspaceSection}>
        <View style={styles.workspaceSectionHead}>
          <Text style={styles.workspaceSectionTitle}>Members</Text>
          <Text style={styles.workspaceSectionCount}>{groupDetail.members.length}/{group.memberCap ?? "Open"}</Text>
        </View>
        {groupDetail.members.map((member) => (
          <View key={member.id} style={styles.workspaceRow}>
            <View style={styles.workspaceAvatar}>
              <Text style={styles.workspaceAvatarText}>{member.name.slice(0, 1).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.workspaceRowTitle}>
                {member.name}
                {member.userId === currentUserId ? " (You)" : ""}
              </Text>
              <Text style={styles.workspaceRowSub}>Joined {new Date(member.joinedAt).toLocaleDateString()}</Text>
            </View>
            {member.role === "ADMIN" ? (
              <View style={styles.workspaceBadgeAdmin}>
                <Text style={styles.workspaceBadgeAdminText}>Admin</Text>
              </View>
            ) : null}
          </View>
        ))}
      </View>
      ) : null}

      {/* CURRENT CYCLE */}
      {wsTab === "cycle" ? (
      <View style={styles.workspaceSection}>
        <View style={styles.workspaceSectionHead}>
          <Text style={styles.workspaceSectionTitle}>Current cycle</Text>
          {currentCycle ? <Text style={styles.workspaceSectionCount}>#{currentCycle.cycleNumber}</Text> : null}
        </View>
        {currentCycle ? (
          <>
            <View style={styles.workspaceCollectBanner}>
              <Text style={styles.workspaceCollectLabel}>NEXT TO COLLECT</Text>
              <Text style={styles.workspaceCollectName}>{currentCycle.recipientName}</Text>
              <Text style={styles.workspaceRowSub}>
                Due {new Date(currentCycle.dueAt).toLocaleDateString()} · NGN {currentCycle.collectedTotal.toLocaleString()} of{" "}
                {currentCycle.expectedTotal.toLocaleString()} collected
              </Text>
            </View>
            <Text style={styles.workspaceMini}>Who has paid</Text>
            {currentCycle.payments.map((payment) => {
              const paid = payment.status === "PAID";
              return (
                <View key={payment.id} style={styles.workspaceRow}>
                  <View style={[styles.workspaceDot, paid ? styles.workspaceDotPaid : styles.workspaceDotPending]} />
                  <Text style={[styles.workspaceRowTitle, { flex: 1 }]}>
                    {payment.memberName}
                    {payment.userId === currentUserId ? " (You)" : ""}
                  </Text>
                  <Text style={[styles.workspacePayStatus, paid ? styles.workspacePaid : styles.workspacePending]}>
                    {paid ? "Paid" : "Yet to pay"}
                  </Text>
                </View>
              );
            })}
            {canPayNow ? (
              <Pressable
                accessibilityRole="button"
                disabled={disabled}
                onPress={() => onPay(currentCycle.id)}
                style={[styles.primaryButton, disabled && styles.buttonDisabled, { marginTop: 10 }]}
              >
                {isPaying ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Pay my contribution</Text>}
              </Pressable>
            ) : (
              <Text style={styles.workspaceHint}>
                {myPayment?.status === "PAID" ? "You have paid for this cycle." : "No contribution is due from you right now."}
              </Text>
            )}
            {lastPayment?.cycle.id === currentCycle.id ? (
              <Text style={styles.workspaceHint}>
                Last payment: {lastPayment.payment.status} · NGN {lastPayment.payment.amount.toLocaleString()}
              </Text>
            ) : null}
          </>
        ) : (
          <Text style={styles.emptyText}>
            {group.status === "OPEN"
              ? "No active cycle yet. An admin needs to start the group."
              : "No active cycle right now."}
          </Text>
        )}
      </View>
      ) : null}

      {/* COMPLETED CYCLES */}
      {wsTab === "cycle" ? (
      <View style={styles.workspaceSection}>
        <View style={styles.workspaceSectionHead}>
          <Text style={styles.workspaceSectionTitle}>Completed cycles</Text>
          <Text style={styles.workspaceSectionCount}>{completedCycles.length}</Text>
        </View>
        {completedCycles.length ? (
          completedCycles.map((cycle) => (
            <View key={cycle.id} style={styles.workspaceRow}>
              <View style={styles.workspaceCycleBadge}>
                <Text style={styles.workspaceCycleBadgeText}>{cycle.cycleNumber}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.workspaceRowTitle}>{cycle.recipientName} collected</Text>
                <Text style={styles.workspaceRowSub}>
                  NGN {cycle.payoutAmount.toLocaleString()}
                  {cycle.payout?.completedAt ? ` · ${new Date(cycle.payout.completedAt).toLocaleDateString()}` : ""}
                </Text>
              </View>
              <Text style={styles.workspacePaid}>✓</Text>
            </View>
          ))
        ) : (
          <Text style={styles.emptyText}>No completed cycles yet.</Text>
        )}
      </View>
      ) : null}

      {/* VOTING */}
      {wsTab === "votes" ? (
      <View style={styles.workspaceSection}>
        <View style={styles.workspaceSectionHead}>
          <Text style={styles.workspaceSectionTitle}>Voting</Text>
          {activeProposals.length ? (
            <View style={styles.workspaceLiveDot}>
              <Text style={styles.workspaceLiveDotText}>{activeProposals.length} active</Text>
            </View>
          ) : null}
        </View>
        {activeProposals.length ? (
          activeProposals.map((proposal) => {
            const myVote = proposal.votes.find((vote) => vote.userId === currentUserId) ?? null;
            return (
              <Pressable
                accessibilityRole="button"
                key={proposal.id}
                onPress={() => setVoteProposalId(proposal.id)}
                style={styles.workspaceVoteRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.workspaceRowTitle}>{governanceTypeLabel(proposal.type)}</Text>
                  <Text numberOfLines={1} style={styles.workspaceRowSub}>
                    {proposal.reason ?? proposal.targetUserName ?? "Group decision"} · closes{" "}
                    {new Date(proposal.votingEndsAt).toLocaleDateString()}
                  </Text>
                  <Text style={styles.workspaceRowSub}>
                    {proposal.tally.approve} approve · {proposal.tally.reject} reject · quorum {proposal.quorumRequired}
                  </Text>
                </View>
                {myVote ? (
                  <View style={styles.workspaceBadgeDone}>
                    <Text style={styles.workspaceBadgeDoneText}>You: {myVote.vote === "APPROVE" ? "Approved" : "Rejected"}</Text>
                  </View>
                ) : (
                  <View style={styles.workspaceBadgeVote}>
                    <Text style={styles.workspaceBadgeVoteText}>Vote ›</Text>
                  </View>
                )}
              </Pressable>
            );
          })
        ) : (
          <Text style={styles.emptyText}>No active votes right now.</Text>
        )}
        {closedProposals.length ? (
          <>
            <Text style={styles.workspaceMini}>Completed votes</Text>
            {closedProposals.slice(0, 5).map((proposal) => (
              <View key={proposal.id} style={styles.workspaceRow}>
                <Text numberOfLines={1} style={[styles.workspaceRowTitle, { flex: 1 }]}>
                  {governanceTypeLabel(proposal.type)}
                </Text>
                <Text style={proposal.state === "APPROVED" ? styles.workspacePaid : styles.workspacePending}>{proposal.state}</Text>
              </View>
            ))}
          </>
        ) : null}
      </View>
      ) : null}

      {/* ADMIN */}
      {isAdmin && wsTab === "admin" ? (
        <View style={[styles.workspaceSection, styles.workspaceAdminSection]}>
          <View style={styles.workspaceSectionHead}>
            <Text style={styles.workspaceSectionTitle}>Admin controls</Text>
            <View style={styles.workspaceBadgeAdmin}>
              <Text style={styles.workspaceBadgeAdminText}>Admin</Text>
            </View>
          </View>
          <Text style={styles.workspaceRowSub}>
            You manage this group. Invite members, start the group to begin cycles, and start votes for group decisions.
          </Text>

          {/* Start group */}
          {canStart ? (
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              onPress={onStartGroup}
              style={[styles.primaryButton, disabled && styles.buttonDisabled, { marginTop: 10 }]}
            >
              {isStartingGroup ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Start group</Text>}
            </Pressable>
          ) : group.status === "OPEN" ? (
            <Text style={styles.workspaceHint}>Add at least 2 members before you can start the group.</Text>
          ) : (
            <Text style={styles.workspaceHint}>Group status: {group.status}</Text>
          )}

          {/* Invite member */}
          {!inviteOpen ? (
            <Pressable
              accessibilityRole="button"
              disabled={disabled}
              onPress={() => setInviteOpen(true)}
              style={[styles.secondaryButton, disabled && styles.buttonDisabled, { marginTop: 10 }]}
            >
              <Text style={styles.secondaryButtonText}>Invite a member</Text>
            </Pressable>
          ) : (
            <View style={styles.workspaceAdminForm}>
              <Text style={styles.workspaceMini}>Invite a member</Text>
              <Field
                autoCapitalize="none"
                keyboardType="email-address"
                label="Member email"
                onChangeText={setInviteEmail}
                placeholder="name@email.com"
                value={inviteEmail}
              />
              <Field
                keyboardType="phone-pad"
                label="Phone for WhatsApp (optional)"
                onChangeText={setInvitePhone}
                placeholder="0803 000 0000"
                value={invitePhone}
              />
              <Field label="Message (optional)" onChangeText={setInviteMessage} placeholder="Join our group" value={inviteMessage} />
              <Text style={styles.workspaceHint}>Sends the in-app invite and opens WhatsApp so you can share the join link too.</Text>
              <View style={styles.voteButtonRow}>
                <Pressable
                  accessibilityRole="button"
                  disabled={disabled || inviteEmail.trim().length < 3}
                  onPress={() => {
                    onInviteMember(inviteEmail, inviteMessage);
                    setInviteShare({ email: inviteEmail.trim(), phone: invitePhone.trim() });
                    setInviteEmail("");
                    setInvitePhone("");
                    setInviteMessage("");
                    setInviteOpen(false);
                  }}
                  style={[styles.primaryButton, { flex: 1 }, (disabled || inviteEmail.trim().length < 3) && styles.buttonDisabled]}
                >
                  {isInviting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Send invite</Text>}
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => setInviteOpen(false)} style={[styles.secondaryButton, { flex: 1 }]}>
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Start a vote */}
          <Text style={[styles.workspaceMini, { marginTop: 12 }]}>Start a vote</Text>
          {group.status !== "ACTIVE" ? (
            <Text style={styles.workspaceHint}>Votes open once the group has started its cycles.</Text>
          ) : otherMembers.length ? (
            <>
              <View style={styles.voteButtonRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setVoteMode(voteMode === "order" ? "none" : "order");
                    setPayoutOrder(reorderableMembers);
                  }}
                  style={[styles.workspaceChoice, voteMode === "order" && styles.workspaceChoiceActive]}
                >
                  <Text style={[styles.workspaceChoiceText, voteMode === "order" && styles.workspaceChoiceTextActive]}>Change payout order</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setVoteMode(voteMode === "exit" ? "none" : "exit")}
                  style={[styles.workspaceChoice, voteMode === "exit" && styles.workspaceChoiceActive]}
                >
                  <Text style={[styles.workspaceChoiceText, voteMode === "exit" && styles.workspaceChoiceTextActive]}>Remove a member</Text>
                </Pressable>
              </View>

              {voteMode === "exit" ? (
                <View style={styles.workspaceAdminForm}>
                  <Text style={styles.workspaceRowSub}>Choose the member and give a reason. Members vote to approve or reject.</Text>
                  {otherMembers.map((member) => (
                    <Pressable
                      accessibilityRole="button"
                      key={member.id}
                      onPress={() => setExitTargetId(member.userId)}
                      style={[styles.workspaceMemberPick, exitTargetId === member.userId && styles.workspaceMemberPickActive]}
                    >
                      <Text style={[styles.workspaceRowTitle, exitTargetId === member.userId && { color: theme.onPrimary }]}>{member.name}</Text>
                    </Pressable>
                  ))}
                  <Field label="Reason (min 5 characters)" onChangeText={setExitReason} placeholder="Why remove this member?" value={exitReason} />
                  <Pressable
                    accessibilityRole="button"
                    disabled={disabled || !exitTargetId || exitReason.trim().length < 5}
                    onPress={() => {
                      if (exitTargetId) {
                        onProposeMemberExit(exitTargetId, exitReason);
                        setExitTargetId(null);
                        setExitReason("");
                        setVoteMode("none");
                      }
                    }}
                    style={[styles.primaryButton, (disabled || !exitTargetId || exitReason.trim().length < 5) && styles.buttonDisabled]}
                  >
                    {isProposing ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Start removal vote</Text>}
                  </Pressable>
                </View>
              ) : null}

              {voteMode === "order" && payoutOrder.length < 2 ? (
                <View style={styles.workspaceAdminForm}>
                  <Text style={styles.workspaceRowSub}>
                    A payout-order vote can only reorder members who haven't been assigned a payout yet. There aren't
                    enough of them left to reorder right now.
                  </Text>
                </View>
              ) : null}

              {voteMode === "order" && payoutOrder.length >= 2 ? (
                <View style={styles.workspaceAdminForm}>
                  <Text style={styles.workspaceRowSub}>Set the order the remaining members collect their payout, then start the vote.</Text>
                  {payoutOrder.map((member, index) => (
                    <View key={member.id} style={styles.workspaceOrderRow}>
                      <Text style={styles.workspaceOrderNum}>{index + 1}</Text>
                      <Text style={[styles.workspaceRowTitle, { flex: 1 }]}>
                        {member.name}
                        {member.userId === currentUserId ? " (You)" : ""}
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        disabled={index === 0}
                        onPress={() => setPayoutOrder(moveItem(payoutOrder, index, index - 1))}
                        style={[styles.workspaceOrderBtn, index === 0 && styles.buttonDisabled]}
                      >
                        <Text style={styles.workspaceOrderBtnText}>▲</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        disabled={index === payoutOrder.length - 1}
                        onPress={() => setPayoutOrder(moveItem(payoutOrder, index, index + 1))}
                        style={[styles.workspaceOrderBtn, index === payoutOrder.length - 1 && styles.buttonDisabled]}
                      >
                        <Text style={styles.workspaceOrderBtnText}>▼</Text>
                      </Pressable>
                    </View>
                  ))}
                  <Pressable
                    accessibilityRole="button"
                    disabled={disabled}
                    onPress={() => {
                      onProposePayoutOrder(payoutOrder.map((member) => member.userId));
                      setVoteMode("none");
                    }}
                    style={[styles.primaryButton, disabled && styles.buttonDisabled]}
                  >
                    {isProposing ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Start payout-order vote</Text>}
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : (
            <Text style={styles.workspaceHint}>Invite more members first — votes need at least one other member.</Text>
          )}

          {/* Join requests */}
          {pendingRequests.length ? (
            <>
              <Text style={styles.workspaceMini}>Pending join requests</Text>
              {pendingRequests.map((request) => (
                <View key={request.id} style={styles.workspaceRow}>
                  <Text style={[styles.workspaceRowTitle, { flex: 1 }]}>{request.userName}</Text>
                  <Text style={styles.workspaceRowSub}>{new Date(request.createdAt).toLocaleDateString()}</Text>
                </View>
              ))}
            </>
          ) : null}
        </View>
      ) : null}

      {/* WHATSAPP INVITE MODAL */}
      <Modal animationType="fade" onRequestClose={() => setInviteShare(null)} transparent visible={Boolean(inviteShare)}>
        <View style={styles.groupModalBackdrop}>
          <View style={styles.voteModalCard}>
            {inviteShare
              ? (() => {
                  const inviteLink = webAppUrl("/groups");
                  const inviteText = `You're invited to join "${group.name}" on Assist — a group savings (esusu) circle. Contribution: NGN ${group.contributionAmount.toLocaleString()} ${frequencySuffix(
                    group.contributionFrequency
                  )}. Join here: ${inviteLink}`;
                  const waNumber = inviteShare.phone ? invoiceWhatsAppNumber(inviteShare.phone) : "";
                  const waUrl =
                    waNumber.length >= 11
                      ? `https://wa.me/${waNumber}?text=${encodeURIComponent(inviteText)}`
                      : `https://wa.me/?text=${encodeURIComponent(inviteText)}`;
                  return (
                    <>
                      <Text style={styles.voteModalTitle}>Invite sent ✓</Text>
                      <Text style={styles.workspaceRowSub}>
                        The in-app invite was sent to {inviteShare.email}. Share the WhatsApp invite so they can join faster.
                      </Text>
                      <View style={styles.inviteLinkBox}>
                        <Text style={styles.inviteLinkText}>{inviteText}</Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          Linking.openURL(waUrl);
                          setInviteShare(null);
                        }}
                        style={styles.inviteWaButton}
                      >
                        <Text style={styles.inviteWaButtonText}>Share on WhatsApp</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" onPress={() => setInviteShare(null)} style={styles.secondaryButton}>
                        <Text style={styles.secondaryButtonText}>Done</Text>
                      </Pressable>
                    </>
                  );
                })()
              : null}
          </View>
        </View>
      </Modal>

      {/* VOTE MODAL */}
      <Modal animationType="fade" onRequestClose={() => setVoteProposalId(null)} transparent visible={Boolean(voteProposal)}>
        <View style={styles.groupModalBackdrop}>
          <View style={styles.voteModalCard}>
            {voteProposal ? (
              <>
                <Text style={styles.voteModalTitle}>{governanceTypeLabel(voteProposal.type)}</Text>
                <Text style={styles.workspaceRowSub}>
                  {voteProposal.reason ?? voteProposal.targetUserName ?? "Group decision"}
                </Text>
                <View style={styles.voteTallyRow}>
                  <View style={styles.voteTallyCell}>
                    <Text style={styles.voteTallyNum}>{voteProposal.tally.approve}</Text>
                    <Text style={styles.workspaceRowSub}>Approve</Text>
                  </View>
                  <View style={styles.voteTallyCell}>
                    <Text style={styles.voteTallyNum}>{voteProposal.tally.reject}</Text>
                    <Text style={styles.workspaceRowSub}>Reject</Text>
                  </View>
                  <View style={styles.voteTallyCell}>
                    <Text style={styles.voteTallyNum}>{voteProposal.quorumRequired}</Text>
                    <Text style={styles.workspaceRowSub}>Quorum</Text>
                  </View>
                </View>
                <Text style={styles.workspaceRowSub}>Voting closes {new Date(voteProposal.votingEndsAt).toLocaleString()}</Text>
                {myVoteOnOpen ? (
                  <Text style={styles.workspaceHint}>You voted {myVoteOnOpen.vote === "APPROVE" ? "Approve" : "Reject"}.</Text>
                ) : (
                  <View style={styles.voteButtonRow}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={disabled}
                      onPress={() => {
                        onCastVote(voteProposal.id, "APPROVE");
                        setVoteProposalId(null);
                      }}
                      style={[styles.voteApprove, disabled && styles.buttonDisabled]}
                    >
                      <Text style={styles.voteApproveText}>Approve</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={disabled}
                      onPress={() => {
                        onCastVote(voteProposal.id, "REJECT");
                        setVoteProposalId(null);
                      }}
                      style={[styles.voteReject, disabled && styles.buttonDisabled]}
                    >
                      <Text style={styles.voteRejectText}>Reject</Text>
                    </Pressable>
                  </View>
                )}
                <Pressable accessibilityRole="button" onPress={() => setVoteProposalId(null)} style={styles.secondaryButton}>
                  <Text style={styles.secondaryButtonText}>Close</Text>
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

function P2PLoansCard({
  agreementType,
  agreements,
  borrowerEmail,
  borrowerName,
  borrowerPhone,
  borrowerWhatsappOptIn,
  borrowerLookup,
  isLookingUpBorrower,
  onLookupBorrower,
  currentUserId,
  depositAmount,
  disabled,
  dueAt,
  interestEnabled,
  interestAmount,
  isSubmitting,
  onCancel,
  onConfirmRepayment,
  onEvaluate,
  onLoadDetail,
  onPickType,
  onPropose,
  onRepay,
  onRespond,
  payMethod,
  payReference,
  periodCount,
  principalAmount,
  purpose,
  repaymentAmount,
  scheduleFrequency,
  setAgreementType,
  setBorrowerEmail,
  setBorrowerName,
  setBorrowerPhone,
  setBorrowerWhatsappOptIn,
  setDepositAmount,
  setDueAt,
  setInterestEnabled,
  setInterestAmount,
  setPayMethod,
  setPayReference,
  setPeriodCount,
  setPrincipalAmount,
  setPurpose,
  setRepaymentAmount,
  setScheduleFrequency,
  setStartAt,
  setSubjectReference,
  startAt,
  subjectReference
}: {
  agreementType: P2PAgreementType | null;
  agreements: P2PAgreementsMineListResponse["agreements"];
  borrowerEmail: string;
  borrowerName: string;
  borrowerPhone: string;
  borrowerWhatsappOptIn: boolean;
  borrowerLookup: any;
  isLookingUpBorrower: boolean;
  onLookupBorrower: () => void;
  currentUserId: string;
  depositAmount: string;
  disabled: boolean;
  dueAt: string;
  interestEnabled: boolean;
  interestAmount: string;
  isSubmitting: boolean;
  onCancel: (agreementId: string) => void;
  onConfirmRepayment: (repaymentId: string, kind: "confirm" | "dispute") => void;
  onEvaluate: (agreementId: string) => void;
  onLoadDetail: (agreementId: string) => Promise<P2PAgreementDetailResponse | undefined>;
  onPickType: (type: P2PAgreementType) => void;
  onPropose: () => Promise<PublicP2PAgreement | undefined>;
  onRepay: (agreementId: string) => Promise<MakeP2PPaymentResult | undefined>;
  onRespond: (agreementId: string, status: "ACCEPTED" | "DECLINED") => void;
  payMethod: P2PPaymentMethod;
  payReference: string;
  periodCount: string;
  principalAmount: string;
  purpose: string;
  repaymentAmount: string;
  scheduleFrequency: P2PScheduleFrequency;
  setAgreementType: (value: P2PAgreementType | null) => void;
  setBorrowerEmail: (value: string) => void;
  setBorrowerName: (value: string) => void;
  setBorrowerPhone: (value: string) => void;
  setBorrowerWhatsappOptIn: (value: boolean) => void;
  setDepositAmount: (value: string) => void;
  setDueAt: (value: string) => void;
  setInterestEnabled: (value: boolean) => void;
  setInterestAmount: (value: string) => void;
  setPayMethod: (value: P2PPaymentMethod) => void;
  setPayReference: (value: string) => void;
  setPeriodCount: (value: string) => void;
  setPrincipalAmount: (value: string) => void;
  setPurpose: (value: string) => void;
  setRepaymentAmount: (value: string) => void;
  setScheduleFrequency: (value: P2PScheduleFrequency) => void;
  setStartAt: (value: string) => void;
  setSubjectReference: (value: string) => void;
  startAt: string;
  subjectReference: string;
}) {
  type LendingFilter = "all" | "active";
  const [filter, setFilter] = useState<LendingFilter>("all");
  const [proposeOpen, setProposeOpen] = useState(false);
  const [showMoreDetails, setShowMoreDetails] = useState(false);
  const [createdAgreement, setCreatedAgreement] = useState<PublicP2PAgreement | null>(null);
  const [agreementExecuted, setAgreementExecuted] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);
  // The list payload has no schedule or payments, so the sheet fetches them on open.
  const [detailSchedule, setDetailSchedule] = useState<P2PSchedulePeriod[]>([]);
  const [detailRepayments, setDetailRepayments] = useState<P2PRepaymentSummary[]>([]);
  // Receipt shown after a payment, with a WhatsApp share for the payee.
  const [paymentReceipt, setPaymentReceipt] = useState<{ repayment: P2PRepaymentSummary; agreement: PublicP2PAgreement; shareToken: string | null } | null>(null);
  const detailAgreement = detailId ? agreements.find((a) => a.id === detailId) ?? null : null;

  const spec = agreementType ? uiSpecFor(agreementType) : null;
  const isScheduled = scheduleFrequency !== "ONE_OFF";
  const periodCountValue = Math.max(1, Number(periodCount) || 1);
  const amountValue = Number(principalAmount) || 0;
  const totalValue = isScheduled
    ? amountValue * periodCountValue
    : amountValue + (spec?.supportsInterest ? Number(interestAmount) || 0 : 0);

  function openDetail(agreementId: string) {
    setDetailId(agreementId);
    setDetailSchedule([]);
    setDetailRepayments([]);
    void onLoadDetail(agreementId).then((detail) => {
      if (detail) {
        setDetailSchedule(detail.schedule);
        setDetailRepayments(detail.repayments);
      }
    });
  }

  function closeDetail() {
    setDetailId(null);
    setDetailSchedule([]);
    setDetailRepayments([]);
  }

  // Wraps the parent repay handler so a successful payment shows a shareable
  // receipt, mirroring the web flow.
  async function onSubmitPayment(agreementId: string) {
    const result = await onRepay(agreementId);
    if (result?.repayment) {
      setPaymentReceipt({
        repayment: result.repayment,
        agreement: result.agreement ?? detailAgreement!,
        shareToken: result.shareToken ?? null
      });
      closeDetail();
    }
  }

  // After the payee confirms/disputes, refresh the sheet so the settled payment
  // drops out of the "awaiting confirmation" list without a reopen.
  async function onResolveRepayment(repaymentId: string, kind: "confirm" | "dispute") {
    await onConfirmRepayment(repaymentId, kind);
    if (detailId) {
      const detail = await onLoadDetail(detailId);
      if (detail) {
        setDetailSchedule(detail.schedule);
        setDetailRepayments(detail.repayments);
      }
    }
  }

  function openPropose() {
    setAgreementType(null);
    setShowMoreDetails(false);
    setProposeOpen(true);
  }

  // Wraps the parent propose handler so a successful create shows the same
  // success flow (PDF + WhatsApp) as trade credit.
  async function onSubmitPropose() {
    const created = await onPropose();
    if (created) {
      setCreatedAgreement(created);
      setAgreementExecuted(true);
      setProposeOpen(false);
    }
  }

  const createdSpec = createdAgreement ? uiSpecFor(createdAgreement.agreementType) : null;
  const createdWaNumber = createdAgreement?.borrowerPhone ? invoiceWhatsAppNumber(createdAgreement.borrowerPhone) : "";
  const createdInviteUrl =
    createdAgreement && createdSpec && createdWaNumber.length >= 11
      ? `https://wa.me/${createdWaNumber}?text=${encodeURIComponent(
          `A ${createdSpec.documentTitle.toLowerCase()} has been prepared for you totalling NGN ${createdAgreement.totalRepayable.toLocaleString()}${
            createdAgreement.scheduleFrequency === "ONE_OFF"
              ? `, due by ${new Date(createdAgreement.dueAt).toLocaleDateString()}`
              : `, across ${createdAgreement.periodCount} ${PERIOD_NOUNS[createdAgreement.scheduleFrequency]}${
                  createdAgreement.periodCount === 1 ? "" : "s"
                }`
          }.\n\nOpen the PDF: ${webAppUrl(`/agreements/${createdAgreement.id}/pdf`)}\nReview and accept here: ${webAppUrl(`/agreements/${createdAgreement.id}`)}`
        )}`
      : "";

  const stats = agreements.reduce(
    (acc, a) => {
      // lenderId is the party owed across every type — landlord, seller, employer.
      const isObligee = a.lenderId === currentUserId;
      if (isObligee) acc.owedToMe += a.outstanding;
      else acc.iOwe += a.outstanding;
      acc.outstanding += a.outstanding;
      if (a.status === "ACTIVE" || a.status === "PROPOSED") acc.active += 1;
      return acc;
    },
    { owedToMe: 0, iOwe: 0, outstanding: 0, active: 0 }
  );

  const filtered = agreements.filter((a) => {
    if (filter === "active") return a.status === "ACTIVE" || a.status === "PROPOSED";
    return true;
  });

  function statusPalette(status: string): { color: string; label: string } {
    if (status === "COMPLETED") return { color: theme.success, label: "Completed" };
    if (status === "ACTIVE") return { color: theme.primary, label: "Active" };
    if (status === "PROPOSED") return { color: theme.warning, label: "Proposed" };
    if (status === "DEFAULTED") return { color: theme.danger, label: "Defaulted" };
    return { color: theme.onSurfaceVariant, label: status };
  }

  function schedulePalette(status: P2PSchedulePeriod["status"]): { color: string; label: string } {
    if (status === "PAID") return { color: theme.success, label: "ON TIME" };
    if (status === "LATE") return { color: theme.warning, label: "LATE" };
    if (status === "MISSED") return { color: theme.danger, label: "MISSED" };
    return { color: theme.onSurfaceVariant, label: "DUE" };
  }

  return (
    <View>
      <SuccessModal
        visible={agreementExecuted && Boolean(createdAgreement)}
        onClose={() => setAgreementExecuted(false)}
        kicker="Agreement recorded"
        title={`Your ${createdSpec ? createdSpec.documentTitle.toLowerCase() : "agreement"} is ready`}
        body={`The agreement has been recorded. Share the notice with the ${
          createdSpec ? createdSpec.obligorLabel.toLowerCase() : "other party"
        } so they can review and accept it.`}
      >
        {createdInviteUrl ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(createdInviteUrl)}
            style={styles.successButton}
          >
            <Text style={styles.successButtonText}>Send WhatsApp notice</Text>
          </Pressable>
        ) : null}
        {createdAgreement ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(webAppUrl(`/agreements/${createdAgreement.id}/pdf`))}
            style={styles.successButton}
          >
            <Text style={styles.successButtonText}>Open agreement PDF</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={() => setAgreementExecuted(false)} style={styles.successButtonGhost}>
          <Text style={styles.successButtonGhostText}>Done</Text>
        </Pressable>
      </SuccessModal>

      {/* Quick stats: two compact badges instead of a summary-card stack */}
      <View style={[styles.lendingSummaryRow, { marginBottom: 14 }]}>
        <View style={styles.lendingSummaryCard}>
          <Text style={styles.lendingSummaryEyebrow}>OWED TO YOU</Text>
          <Text style={styles.lendingSummaryValue}>₦{stats.owedToMe.toLocaleString()}</Text>
        </View>
        <View style={styles.lendingSummaryCard}>
          <Text style={styles.lendingSummaryEyebrow}>YOU OWE</Text>
          <Text style={styles.lendingSummaryValue}>₦{stats.iOwe.toLocaleString()}</Text>
        </View>
      </View>

      <View style={styles.tradeCreditListToolbar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.tradeCreditToolbarFilters}
          contentContainerStyle={styles.lendingFiltersContent}
        >
          {(
            [
              ["all", "All"],
              ["active", "Active"],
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
        <Pressable accessibilityRole="button" onPress={openPropose} style={styles.tradeCreditCreateButton}>
          <Text style={styles.tradeCreditCreateButtonIcon}>+</Text>
          <Text style={styles.tradeCreditCreateButtonText}>New agreement</Text>
        </Pressable>
      </View>

      {/* Agreements list - compact cards, expand on click */}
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
              ? "Record a tenancy, a loan, contract work, or an installment sale — every payment builds a verified track record."
              : "Try another filter above."}
          </Text>
        </View>
      ) : (
        filtered.map((agreement) => {
          const isObligee = agreement.lenderId === currentUserId;
          const cardSpec = uiSpecFor(agreement.agreementType);
          const palette = statusPalette(agreement.status);
          const dueDate = new Date(agreement.dueAt);
          const isOverdue = (agreement.status === "ACTIVE" || agreement.status === "PROPOSED") && dueDate < new Date();
          const total = agreement.totalRepayable;
          const outstanding = agreement.outstanding;
          return (
            <Pressable
              accessibilityRole="button"
              key={agreement.id}
              onPress={() => openDetail(agreement.id)}
              style={styles.transactionRow}
            >
              <View style={[styles.catBadge, { backgroundColor: palette.color, width: 40, height: 40 }]}>
                <Text style={{ color: "white", fontSize: 16, fontWeight: "800" }}>{cardSpec.icon}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={styles.walletHistoryTitle}>
                  {cardSpec.label}
                  {agreement.subjectReference ? ` · ${agreement.subjectReference}` : ""}
                </Text>
                <Text style={[styles.walletHistoryMeta, isOverdue && { color: theme.danger }]}>
                  {isOverdue ? "OVERDUE" : palette.label} · {dueDate.toLocaleDateString()}
                </Text>
              </View>
              <Text style={[styles.walletHistoryAmount, isObligee && styles.walletHistoryAmountCredit]}>
                {isObligee ? "+" : "−"}₦{outstanding.toLocaleString()}
              </Text>
            </Pressable>
          );
        })
      )}

      <Modal animationType="slide" onRequestClose={closeDetail} transparent visible={Boolean(detailAgreement)}>
        <View style={styles.groupModalBackdrop}>
          <View style={styles.groupModalCard}>
            {detailAgreement
              ? (() => {
                  const isObligee = detailAgreement.lenderId === currentUserId;
                  const detailSpec = uiSpecFor(detailAgreement.agreementType);
                  const palette = statusPalette(detailAgreement.status);
                  const dueDate = new Date(detailAgreement.dueAt);
                  const isOverdue =
                    (detailAgreement.status === "ACTIVE" || detailAgreement.status === "PROPOSED") &&
                    dueDate < new Date();
                  const scheduled = detailAgreement.scheduleFrequency !== "ONE_OFF";
                  return (
                    <>
                      <View style={styles.groupModalHeader}>
                        <Text numberOfLines={1} style={styles.groupModalTitle}>
                          {detailSpec.documentTitle}
                        </Text>
                        <Pressable accessibilityRole="button" onPress={closeDetail} style={styles.walletActionClose}>
                          <Text style={styles.walletActionCloseText}>✕</Text>
                        </Pressable>
                      </View>
                      <ScrollView contentContainerStyle={styles.groupModalScrollContent} showsVerticalScrollIndicator={false}>
                        <Text style={[styles.lendingCardStatus, { color: isOverdue ? theme.danger : palette.color, marginBottom: 10 }]}>
                          {isOverdue ? "OVERDUE" : palette.label.toUpperCase()}
                        </Text>
                        <Text style={[styles.agreementRoleLine, { marginBottom: 10 }]}>
                          You are the {isObligee ? detailSpec.obligeeLabel.toLowerCase() : detailSpec.obligorLabel.toLowerCase()}
                        </Text>
                        {detailAgreement.subjectReference && detailSpec.subjectLabel ? (
                          <View style={{ marginBottom: 10 }}>
                            <Text style={styles.lendingCardMetaLabel}>{detailSpec.subjectLabel.toUpperCase()}</Text>
                            <Text style={styles.lendingCardMetaValue}>{detailAgreement.subjectReference}</Text>
                          </View>
                        ) : null}
                        <View style={styles.lendingCardMeta}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lendingCardMetaLabel}>
                              {scheduled ? detailSpec.amountLabel.toUpperCase() : "AMOUNT"}
                            </Text>
                            <Text style={styles.lendingCardMetaValue}>₦{detailAgreement.principalAmount.toLocaleString()}</Text>
                          </View>
                          {detailSpec.supportsInterest ? (
                            <View style={{ flex: 1 }}>
                              <Text style={styles.lendingCardMetaLabel}>EXTRA CHARGE</Text>
                              <Text style={styles.lendingCardMetaValue}>₦{(detailAgreement.interestAmount ?? 0).toLocaleString()}</Text>
                            </View>
                          ) : detailAgreement.depositAmount ? (
                            <View style={{ flex: 1 }}>
                              <Text style={styles.lendingCardMetaLabel}>
                                {detailAgreement.agreementType === "RENT" ? "SECURITY DEPOSIT" : "DEPOSIT PAID"}
                              </Text>
                              <Text style={styles.lendingCardMetaValue}>₦{detailAgreement.depositAmount.toLocaleString()}</Text>
                            </View>
                          ) : null}
                        </View>
                        {detailAgreement.depositAmount ? (
                          <Text style={styles.depositNote}>
                            {detailAgreement.agreementType === "RENT"
                              ? "The security deposit (caution fee) is held by the landlord against damage or unpaid rent, and refunded at the end of the tenancy less any lawful deductions. Assist does not hold or move this money."
                              : "The deposit is the amount already paid up front toward the total price. Assist does not hold or move this money."}
                          </Text>
                        ) : null}
                        <View style={[styles.lendingCardMeta, { marginTop: 10 }]}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lendingCardMetaLabel}>TOTAL</Text>
                            <Text style={styles.lendingCardMetaValue}>₦{detailAgreement.totalRepayable.toLocaleString()}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lendingCardMetaLabel}>PAID SO FAR</Text>
                            <Text style={styles.lendingCardMetaValue}>₦{detailAgreement.repaidTotal.toLocaleString()}</Text>
                          </View>
                        </View>
                        {/* Progress toward fully settled — reads at a glance for a partial payer. */}
                        <View style={styles.paidProgressTrack}>
                          <View
                            style={[
                              styles.paidProgressFill,
                              {
                                width: `${
                                  detailAgreement.totalRepayable > 0
                                    ? Math.min(100, Math.round((detailAgreement.repaidTotal / detailAgreement.totalRepayable) * 100))
                                    : 0
                                }%`
                              }
                            ]}
                          />
                        </View>
                        <View style={[styles.lendingCardMeta, { marginTop: 10 }]}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lendingCardMetaLabel}>STILL OWING</Text>
                            <Text style={styles.lendingCardMetaValue}>₦{detailAgreement.outstanding.toLocaleString()}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lendingCardMetaLabel}>{scheduled ? "ENDS" : "DUE BY"}</Text>
                            <Text style={styles.lendingCardMetaValue}>{dueDate.toLocaleDateString()}</Text>
                          </View>
                        </View>
                        {detailAgreement.purpose ? (
                          <View style={[styles.lendingCardMeta, { marginTop: 10 }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.lendingCardMetaLabel}>NOTES</Text>
                              <Text style={styles.lendingCardMetaValue}>{detailAgreement.purpose}</Text>
                            </View>
                          </View>
                        ) : null}

                        {/* Per-period schedule — the whole point of scheduled
                            types. "Year 2 paid on the anniversary" is a fact
                            worth showing, not a balance to average away. */}
                        {scheduled && detailSchedule.length > 0 ? (
                          <View style={styles.agreementScheduleBlock}>
                            <Text style={styles.agreementScheduleHeading}>PAYMENT SCHEDULE</Text>
                            {detailSchedule.map((period) => {
                              const periodPalette = schedulePalette(period.status);
                              return (
                                <View key={period.id} style={styles.agreementScheduleRow}>
                                  <View style={[styles.agreementScheduleDot, { backgroundColor: periodPalette.color }]} />
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.agreementScheduleRowTitle}>
                                      {capitalise(PERIOD_NOUNS[detailAgreement.scheduleFrequency])} {period.sequence} · ₦
                                      {period.amountDue.toLocaleString()}
                                    </Text>
                                    <Text style={styles.agreementScheduleRowMeta}>
                                      Due {new Date(period.dueAt).toLocaleDateString()}
                                      {period.paidAt ? ` · paid ${new Date(period.paidAt).toLocaleDateString()}` : ""}
                                    </Text>
                                  </View>
                                  <Text style={[styles.agreementScheduleStatus, { color: periodPalette.color }]}>
                                    {periodPalette.label}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>
                        ) : null}

                        <Pressable
                          accessibilityRole="button"
                          onPress={() => Linking.openURL(webAppUrl(`/agreements/${detailAgreement.id}/pdf`))}
                          style={styles.lendingPdfLink}
                        >
                          <Text style={styles.lendingPdfLinkText}>View full agreement (PDF) ›</Text>
                        </Pressable>

                        {!isObligee && detailAgreement.status === "PROPOSED" ? (
                          <>
                            <Text style={styles.agreementAcceptNote}>
                              {detailSpec.disbursesOnAcceptance
                                ? `Accepting disburses ₦${detailAgreement.principalAmount.toLocaleString()} to your wallet.`
                                : "Accepting records the agreement. No money moves now."}
                            </Text>
                            <View style={styles.lendingCardActions}>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  onRespond(detailAgreement.id, "ACCEPTED");
                                  closeDetail();
                                }}
                                style={styles.lendingActionPrimary}
                              >
                                <Text style={styles.lendingActionPrimaryText}>Accept</Text>
                              </Pressable>
                              <Pressable
                                accessibilityRole="button"
                                onPress={() => {
                                  onRespond(detailAgreement.id, "DECLINED");
                                  closeDetail();
                                }}
                                style={styles.lendingActionGhost}
                              >
                                <Text style={styles.lendingActionGhostText}>Decline</Text>
                              </Pressable>
                            </View>
                          </>
                        ) : null}
                        {isObligee && detailAgreement.status === "PROPOSED" ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              onCancel(detailAgreement.id);
                              closeDetail();
                            }}
                            style={[styles.lendingActionGhost, { marginTop: 12 }]}
                          >
                            <Text style={styles.lendingActionGhostText}>Cancel this agreement</Text>
                          </Pressable>
                        ) : null}
                        {!isObligee && detailAgreement.status === "ACTIVE" ? (
                          <View style={{ marginTop: 12, gap: 8 }}>
                            <Field
                              keyboardType="phone-pad"
                              label="How much are you paying?"
                              onChangeText={setRepaymentAmount}
                              value={repaymentAmount}
                            />
                            <Text style={styles.agreementSegmentedLabel}>HOW DID YOU PAY?</Text>
                            {(
                              [
                                ["WALLET", "Through Assist wallet"],
                                ["BANK_TRANSFER", "Bank transfer (outside Assist)"],
                                ["CASH", "Cash (outside Assist)"]
                              ] as const
                            ).map(([value, label]) => {
                              const active = payMethod === value;
                              return (
                                <Pressable
                                  accessibilityRole="button"
                                  key={value}
                                  onPress={() => setPayMethod(value)}
                                  style={[styles.payMethodOption, active && styles.payMethodOptionActive]}
                                >
                                  <View style={[styles.payMethodRadio, active && styles.payMethodRadioOn]} />
                                  <Text style={styles.payMethodLabel}>{label}</Text>
                                </Pressable>
                              );
                            })}
                            {payMethod !== "WALLET" ? (
                              <>
                                <Field
                                  label="Payment reference (optional)"
                                  onChangeText={setPayReference}
                                  value={payReference}
                                />
                                <Text style={styles.agreementFieldHint}>
                                  Records your payment and creates a receipt. The{" "}
                                  {uiSpecFor(detailAgreement.agreementType).obligeeLabel.toLowerCase()} confirms it before
                                  it counts toward your trust record.
                                </Text>
                              </>
                            ) : null}
                            <Pressable
                              accessibilityRole="button"
                              disabled={disabled}
                              onPress={() => onSubmitPayment(detailAgreement.id)}
                              style={[styles.lendingActionPrimary, disabled && styles.buttonDisabled]}
                            >
                              <Text style={styles.lendingActionPrimaryText}>
                                {payMethod === "WALLET" ? "Pay now" : "Record payment"}
                              </Text>
                            </Pressable>
                          </View>
                        ) : null}

                        {/* Payee sees any reported payments awaiting their confirmation. */}
                        {isObligee
                          ? detailRepayments
                              .filter((r) => r.confirmation === "PENDING")
                              .map((r) => (
                                <View key={r.id} style={styles.confirmPaymentBlock}>
                                  <Text style={styles.confirmPaymentTitle}>
                                    Payment reported · ₦{r.amount.toLocaleString()}
                                  </Text>
                                  <Text style={styles.confirmPaymentMeta}>
                                    {payMethodLabel(r.method)}
                                    {r.payerReference ? ` · ${r.payerReference}` : ""} · did you receive it?
                                  </Text>
                                  <View style={styles.lendingCardActions}>
                                    <Pressable
                                      accessibilityRole="button"
                                      disabled={disabled}
                                      onPress={() => onResolveRepayment(r.id, "confirm")}
                                      style={styles.lendingActionPrimary}
                                    >
                                      <Text style={styles.lendingActionPrimaryText}>Yes, received</Text>
                                    </Pressable>
                                    <Pressable
                                      accessibilityRole="button"
                                      disabled={disabled}
                                      onPress={() => onResolveRepayment(r.id, "dispute")}
                                      style={styles.lendingActionGhost}
                                    >
                                      <Text style={styles.lendingActionGhostText}>No</Text>
                                    </Pressable>
                                  </View>
                                </View>
                              ))
                          : null}
                        {isOverdue && detailAgreement.status === "ACTIVE" ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              onEvaluate(detailAgreement.id);
                              closeDetail();
                            }}
                            style={[styles.lendingActionGhost, { marginTop: 12 }]}
                          >
                            <Text style={styles.lendingActionGhostText}>Mark as overdue</Text>
                          </Pressable>
                        ) : null}
                      </ScrollView>
                    </>
                  );
                })()
              : null}
          </View>
        </View>
      </Modal>

      {/* Receipt shown after a payment, with a WhatsApp share for the payee. */}
      <Modal animationType="slide" onRequestClose={() => setPaymentReceipt(null)} transparent visible={Boolean(paymentReceipt)}>
        <View style={styles.groupModalBackdrop}>
          <View style={styles.groupModalCard}>
            {paymentReceipt
              ? (() => {
                  const rSpec = uiSpecFor(paymentReceipt.agreement.agreementType);
                  const witnessed = paymentReceipt.repayment.confirmation === "WITNESSED";
                  return (
                    <>
                      <View style={styles.groupModalHeader}>
                        <Text style={styles.receiptBadge}>✓ Paid via Assist</Text>
                        <Pressable accessibilityRole="button" onPress={() => setPaymentReceipt(null)} style={styles.walletActionClose}>
                          <Text style={styles.walletActionCloseText}>✕</Text>
                        </Pressable>
                      </View>
                      <ScrollView contentContainerStyle={styles.groupModalScrollContent} showsVerticalScrollIndicator={false}>
                        <Text style={styles.receiptNumber}>{paymentReceipt.repayment.receiptNumber}</Text>
                        <View style={styles.receiptAmountBox}>
                          <Text style={styles.lendingCardMetaLabel}>AMOUNT PAID</Text>
                          <Text style={styles.receiptAmountValue}>₦{paymentReceipt.repayment.amount.toLocaleString()}</Text>
                        </View>
                        <View style={[styles.lendingCardMeta, { marginTop: 12 }]}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lendingCardMetaLabel}>METHOD</Text>
                            <Text style={styles.lendingCardMetaValue}>{payMethodLabel(paymentReceipt.repayment.method)}</Text>
                          </View>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.lendingCardMetaLabel}>STATUS</Text>
                            <Text style={styles.lendingCardMetaValue}>{witnessed ? "Settled" : "Awaiting confirmation"}</Text>
                          </View>
                        </View>
                        {!witnessed ? (
                          <Text style={[styles.agreementFieldHint, { marginTop: 12 }]}>
                            Send this receipt to the {rSpec.obligeeLabel.toLowerCase()}. When they confirm, it counts
                            toward your verified payment history.
                          </Text>
                        ) : null}
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => Linking.openURL(buildReceiptShareUrl(paymentReceipt))}
                          style={[styles.lendingActionPrimary, { marginTop: 16 }]}
                        >
                          <Text style={styles.lendingActionPrimaryText}>Send receipt on WhatsApp</Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setPaymentReceipt(null)}
                          style={[styles.lendingActionGhost, { marginTop: 10 }]}
                        >
                          <Text style={styles.lendingActionGhostText}>Done</Text>
                        </Pressable>
                      </ScrollView>
                    </>
                  );
                })()
              : null}
          </View>
        </View>
      </Modal>

      <Modal
        animationType="slide"
        onRequestClose={() => setProposeOpen(false)}
        transparent
        visible={proposeOpen}
      >
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.tradeCreateModalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setProposeOpen(false)} />
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={styles.tradeCreateModalSheet}
            contentContainerStyle={styles.tradeCreateModalContent}
          >
            <View style={styles.tradeCreateMobileCard}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.tradeCreateKicker}>{spec ? spec.documentTitle : "New agreement"}</Text>
                  <Text style={styles.tradeCreateTitle}>
                    {spec ? `${spec.label} agreement` : "What are you agreeing?"}
                  </Text>
                </View>
                <Pressable accessibilityRole="button" onPress={() => setProposeOpen(false)} style={styles.walletActionClose}>
                  <Text style={styles.walletActionCloseText}>✕</Text>
                </Pressable>
              </View>

              {!spec ? (
                // Step 1 — nothing but the choice. Asking for a property address
                // before knowing it's a tenancy is what makes a form a wall.
                <View style={styles.agreementTypeList}>
                  {AGREEMENT_TYPES.map((option) => (
                    <Pressable
                      accessibilityRole="button"
                      key={option.type}
                      onPress={() => onPickType(option.type)}
                      style={styles.agreementTypeOption}
                    >
                      <View style={styles.agreementTypeOptionIcon}>
                        <Text style={styles.agreementTypeOptionIconText}>{option.icon}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.agreementTypeOptionLabel}>{option.label}</Text>
                        <Text style={styles.agreementTypeOptionTagline}>{option.tagline}</Text>
                      </View>
                      <Text style={styles.agreementTypeOptionChevron}>›</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                // Step 2 — only the fields this type actually needs.
                <>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setAgreementType(null)}
                    style={styles.agreementTypeSwitch}
                  >
                    <Text style={styles.agreementTypeSwitchText}>‹ {spec.label} · change</Text>
                  </Pressable>

                  {/* Trust Profile Card - Top Priority */}
                  <View style={{ marginBottom: 16, paddingBottom: 16, borderBottomWidth: 1, borderBottomColor: theme.outlineVariant }}>
                    <Field
                      keyboardType="email-address"
                      label="Assist email (optional)"
                      onChangeText={setBorrowerEmail}
                      onBlur={onLookupBorrower}
                      value={borrowerEmail}
                    />

                    {isLookingUpBorrower ? (
                      <View style={{ marginTop: 12, alignItems: "center", paddingVertical: 12 }}>
                        <ActivityIndicator size="small" color={theme.primary} />
                        <Text style={{ marginTop: 8, fontSize: 12, color: theme.onSurfaceVariant }}>Checking trust profile...</Text>
                      </View>
                    ) : borrowerLookup && agreementType && (agreementType === "LENDING" || agreementType === "RENT" || agreementType === "SERVICE" || agreementType === "INSTALLMENT" || agreementType === "SALARY_ADVANCE") ? (
                      <View style={{ marginTop: 12, padding: 12, backgroundColor: "#e8f5e9", borderRadius: 12, borderLeftWidth: 4, borderLeftColor: "#2e7d32" }}>
                        <View style={{ marginBottom: 10 }}>
                          <Text style={{ fontSize: 11, fontWeight: "800", color: "#1b5e20", letterSpacing: 0.5, marginBottom: 4 }}>
                            {agreementType === "RENT" ? "LANDLORD'S TRUST CHECK" :
                             agreementType === "SERVICE" ? "CLIENT'S TRUST CHECK" :
                             agreementType === "INSTALLMENT" ? "SELLER'S TRUST CHECK" :
                             agreementType === "SALARY_ADVANCE" ? "EMPLOYER'S TRUST CHECK" :
                             "LENDER'S TRUST CHECK"}
                          </Text>
                          <Text style={{ fontSize: 16, fontWeight: "900", color: "#1b5e20" }}>{borrowerLookup.borrowerName}</Text>
                        </View>

                        <View style={{ backgroundColor: "rgba(255,255,255,0.8)", borderRadius: 8, padding: 10, marginBottom: 8 }}>
                          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                            <Text style={{ fontSize: 13, fontWeight: "600", color: theme.onSurface }}>Trust Tier</Text>
                            <View style={{ paddingHorizontal: 10, paddingVertical: 4, backgroundColor: borrowerLookup.financialTrustTier === "NEW" ? "#ffebee" : "#f0f4c3", borderRadius: 6 }}>
                              <Text style={{ fontSize: 13, fontWeight: "800", color: borrowerLookup.financialTrustTier === "NEW" ? "#c62828" : "#827717" }}>{borrowerLookup.financialTrustTier}</Text>
                            </View>
                          </View>

                          <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 8 }}>
                            <Text style={{ fontSize: 13, fontWeight: "600", color: theme.onSurface }}>Assist Score</Text>
                            <Text style={{ fontSize: 14, fontWeight: "800", color: theme.onSurface }}>{borrowerLookup.assistScore}</Text>
                          </View>

                          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                            <Text style={{ fontSize: 13, fontWeight: "600", color: theme.onSurface }}>{borrowerLookup.metric || "On-time Payment"}</Text>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                              <Text style={{ fontSize: 14, fontWeight: "800", color: (borrowerLookup.onTimePaymentRate || borrowerLookup.completionRate || borrowerLookup.repaymentRate || 0) > 85 ? "#1b5e20" : (borrowerLookup.onTimePaymentRate || borrowerLookup.completionRate || borrowerLookup.repaymentRate || 0) > 70 ? "#827717" : "#c62828" }}>
                                {borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0}%
                              </Text>
                              <Text style={{ fontSize: 16 }}>
                                {(borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 85 ? "🟢" : (borrowerLookup.onTimePaymentRate ?? borrowerLookup.completionRate ?? borrowerLookup.repaymentRate ?? 0) > 70 ? "🟡" : "🔴"}
                              </Text>
                            </View>
                          </View>

                          {/* Type-specific metrics */}
                          {agreementType === "RENT" && borrowerLookup.completedTenancies !== undefined ? (
                            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#d0d0d0" }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#1b5e20" }}>{borrowerLookup.completedTenancies}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Completed</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#827717" }}>{borrowerLookup.activeTenancies}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Active</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#c62828" }}>{borrowerLookup.evictionHistory}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Evictions</Text>
                                </View>
                              </View>
                            </View>
                          ) : agreementType === "SERVICE" && borrowerLookup.completedServices !== undefined ? (
                            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#d0d0d0" }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#1b5e20" }}>{borrowerLookup.completedServices}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Completed</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#827717" }}>{borrowerLookup.activeServices}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Active</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#c62828" }}>{borrowerLookup.disputedServices}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Disputed</Text>
                                </View>
                              </View>
                            </View>
                          ) : agreementType === "INSTALLMENT" && borrowerLookup.completedInstallments !== undefined ? (
                            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#d0d0d0" }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#1b5e20" }}>{borrowerLookup.completedInstallments}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Completed</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#827717" }}>{borrowerLookup.activeInstallments}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Active</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#c62828" }}>{borrowerLookup.defaultedInstallments}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Defaulted</Text>
                                </View>
                              </View>
                            </View>
                          ) : agreementType === "SALARY_ADVANCE" && borrowerLookup.completedAdvances !== undefined ? (
                            <View style={{ marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: "#d0d0d0" }}>
                              <View style={{ flexDirection: "row", justifyContent: "space-around" }}>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#1b5e20" }}>{borrowerLookup.completedAdvances}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Repaid</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#827717" }}>{borrowerLookup.activeAdvances}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Active</Text>
                                </View>
                                <View style={{ alignItems: "center" }}>
                                  <Text style={{ fontSize: 14, fontWeight: "900", color: "#c62828" }}>{borrowerLookup.defaultedAdvances}</Text>
                                  <Text style={{ fontSize: 11, fontWeight: "600", color: "#666", marginTop: 2 }}>Defaulted</Text>
                                </View>
                              </View>
                            </View>
                          ) : null}
                        </View>

                        {((borrowerLookup.defaultedAgreementsCount || borrowerLookup.evictionHistory || borrowerLookup.disputedServices || borrowerLookup.defaultedInstallments || borrowerLookup.defaultedAdvances) || 0) > 0 ? (
                          <View style={{ padding: 10, backgroundColor: "#ffebee", borderRadius: 8, borderLeftWidth: 3, borderLeftColor: "#c62828" }}>
                            <Text style={{ fontSize: 12, fontWeight: "700", color: "#c62828" }}>
                              ⚠
                              {agreementType === "RENT" && borrowerLookup.evictionHistory ? ` ${borrowerLookup.evictionHistory} eviction${borrowerLookup.evictionHistory > 1 ? "s" : ""}` :
                               agreementType === "SERVICE" && borrowerLookup.disputedServices ? ` ${borrowerLookup.disputedServices} disputed service${borrowerLookup.disputedServices > 1 ? "s" : ""}` :
                               agreementType === "INSTALLMENT" && borrowerLookup.defaultedInstallments ? ` ${borrowerLookup.defaultedInstallments} defaulted installment${borrowerLookup.defaultedInstallments > 1 ? "s" : ""}` :
                               agreementType === "SALARY_ADVANCE" && borrowerLookup.defaultedAdvances ? ` ${borrowerLookup.defaultedAdvances} unpaid advance${borrowerLookup.defaultedAdvances > 1 ? "s" : ""}` :
                               ` ${borrowerLookup.defaultedAgreementsCount} past default${borrowerLookup.defaultedAgreementsCount > 1 ? "s" : ""}`}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>

                  <Field
                    label={`${spec.counterpartyLabel} name`}
                    onChangeText={setBorrowerName}
                    value={borrowerName}
                  />
                  <Field
                    keyboardType="phone-pad"
                    label={`${spec.counterpartyLabel} phone`}
                    onChangeText={setBorrowerPhone}
                    value={borrowerPhone}
                  />
                  <Field
                    keyboardType="email-address"
                    label="Assist email (optional)"
                    onChangeText={setBorrowerEmail}
                    onBlur={onLookupBorrower}
                    value={borrowerEmail}
                  />

                  {spec.subjectLabel ? (
                    <Field
                      label={spec.subjectLabel}
                      onChangeText={setSubjectReference}
                      placeholder={spec.subjectPlaceholder}
                      value={subjectReference}
                    />
                  ) : null}

                  <Field
                    keyboardType="phone-pad"
                    label={`${spec.amountLabel} (NGN)`}
                    onChangeText={setPrincipalAmount}
                    value={principalAmount}
                  />
                  <Text style={styles.agreementFieldHint}>{spec.amountHint}</Text>

                  {spec.allowedFrequencies.length > 1 ? (
                    <View style={{ marginTop: 12 }}>
                      <Text style={styles.agreementSegmentedLabel}>PAID</Text>
                      <View style={styles.agreementSegmented}>
                        {spec.allowedFrequencies.map((frequency) => {
                          const active = scheduleFrequency === frequency;
                          return (
                            <Pressable
                              accessibilityRole="button"
                              key={frequency}
                              onPress={() => setScheduleFrequency(frequency)}
                              style={[styles.agreementSegment, active && styles.agreementSegmentActive]}
                            >
                              <Text style={[styles.agreementSegmentText, active && styles.agreementSegmentTextActive]}>
                                {FREQUENCY_LABELS[frequency]}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>
                      {agreementType === "RENT" && scheduleFrequency === "ANNUAL" ? (
                        <Text style={styles.agreementFieldHint}>
                          Rent for each year falls due at the start of that year.
                        </Text>
                      ) : null}
                    </View>
                  ) : null}

                  {isScheduled ? (
                    <Field
                      keyboardType="phone-pad"
                      label={`Number of ${PERIOD_NOUNS[scheduleFrequency]}s`}
                      onChangeText={setPeriodCount}
                      value={periodCount}
                    />
                  ) : spec.supportsInterest ? (
                    // Interest is opt-in, like a group's admin fee — plenty of
                    // lending between people who trust each other charges nothing.
                    <>
                      <View style={styles.toggleRow}>
                        <View style={styles.toggleRowCopy}>
                          <Text style={styles.toggleRowLabel}>Charge interest</Text>
                          <Text style={styles.groupMeta}>Leave off for an interest-free loan</Text>
                        </View>
                        <Pressable
                          accessibilityRole="switch"
                          accessibilityState={{ checked: interestEnabled, disabled }}
                          disabled={disabled}
                          onPress={() => setInterestEnabled(!interestEnabled)}
                          style={[styles.switchTrack, interestEnabled && styles.switchTrackOn, disabled && styles.buttonDisabled]}
                        >
                          <View style={styles.switchKnob} />
                        </Pressable>
                      </View>
                      {interestEnabled ? (
                        <Field
                          keyboardType="phone-pad"
                          label="Interest / fee (NGN)"
                          onChangeText={setInterestAmount}
                          value={interestAmount}
                        />
                      ) : null}
                    </>
                  ) : null}

                  {isScheduled ? (
                    <DateField label="Starts on" mode="future" onChange={setStartAt} value={startAt} />
                  ) : (
                    <DateField label="Due date" mode="future" onChange={setDueAt} value={dueAt} />
                  )}

                  {/* Progressive disclosure: optional fields stay folded away so
                      the default form is short enough to read on a phone. */}
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setShowMoreDetails(!showMoreDetails)}
                    style={styles.agreementDisclosure}
                  >
                    <Text style={styles.agreementDisclosureText}>More details</Text>
                    <Text style={styles.agreementDisclosureText}>{showMoreDetails ? "▴" : "▾"}</Text>
                  </Pressable>

                  {showMoreDetails ? (
                    <View style={styles.agreementDisclosurePanel}>
                      {spec.supportsDeposit ? (
                        <>
                          <Field
                            keyboardType="phone-pad"
                            label={`${agreementType === "RENT" ? "Security deposit (caution fee)" : "Deposit paid"} (NGN, optional)`}
                            onChangeText={setDepositAmount}
                            value={depositAmount}
                          />
                          <Text style={styles.agreementFieldHint}>
                            {agreementType === "RENT"
                              ? "Refundable caution fee held by the landlord against damage or unpaid rent, returned at the end of the tenancy. Recorded as evidence — Assist never holds or moves it."
                              : "Amount already paid up front toward the price. Recorded as evidence — Assist never holds or moves it."}
                          </Text>
                        </>
                      ) : null}
                      <Field label="Notes (optional)" onChangeText={setPurpose} value={purpose} />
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
                    </View>
                  ) : null}

                  {amountValue > 0 ? (
                    <View style={styles.agreementSummaryStrip}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.agreementSummaryLabel}>TOTAL</Text>
                        <Text style={styles.agreementSummaryValue}>₦{totalValue.toLocaleString()}</Text>
                      </View>
                      {isScheduled ? (
                        <View style={{ flex: 1 }}>
                          <Text style={styles.agreementSummaryLabel}>SCHEDULE</Text>
                          <Text style={styles.agreementSummaryValue}>
                            ₦{amountValue.toLocaleString()} × {periodCountValue}{" "}
                            {PERIOD_NOUNS[scheduleFrequency]}
                            {periodCountValue === 1 ? "" : "s"}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <Text style={styles.agreementFootNote}>
                    {spec.disbursesOnAcceptance
                      ? `₦${amountValue.toLocaleString()} moves from your wallet to the borrower once they accept.`
                      : "No money moves on acceptance. Assist records the agreement and tracks payments against it."}
                  </Text>

                  <Pressable
                    accessibilityRole="button"
                    disabled={disabled}
                    onPress={onSubmitPropose}
                    style={[styles.primaryButton, disabled && styles.buttonDisabled]}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator color="#ffffff" />
                    ) : (
                      <Text style={styles.primaryButtonText}>Generate {spec.documentTitle.toLowerCase()}</Text>
                    )}
                  </Pressable>
                </>
              )}
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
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
  contributionFrequency,
  disabled,
  groupName,
  isSubmitting,
  memberCap,
  onCreate,
  setAdminFeeAmount,
  setAdminFeeEnabled,
  setContributionAmount,
  setContributionFrequency,
  setGroupName,
  setMemberCap
}: {
  adminFeeAmount: string;
  adminFeeEnabled: boolean;
  contributionAmount: string;
  contributionFrequency: ContributionFrequency;
  disabled: boolean;
  groupName: string;
  isSubmitting: boolean;
  memberCap: string;
  onCreate: () => void;
  setAdminFeeAmount: (value: string) => void;
  setAdminFeeEnabled: (value: boolean) => void;
  setContributionAmount: (value: string) => void;
  setContributionFrequency: (value: ContributionFrequency) => void;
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
        <Field keyboardType="phone-pad" label="Members (optional)" onChangeText={setMemberCap} value={memberCap} />
      </View>
      <Text style={styles.groupMeta}>
        Leave members empty if you're not sure yet — keep inviting until the group is started. Once contributions begin,
        membership locks until the cycle completes.
      </Text>

      <View style={styles.toggleRow}>
        <View style={styles.toggleRowCopy}>
          <Text style={styles.toggleRowLabel}>Charge an admin fee</Text>
          <Text style={styles.groupMeta}>Applies once per full round</Text>
        </View>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: adminFeeEnabled, disabled }}
          disabled={disabled}
          onPress={() => setAdminFeeEnabled(!adminFeeEnabled)}
          style={[styles.switchTrack, adminFeeEnabled && styles.switchTrackOn, disabled && styles.buttonDisabled]}
        >
          <View style={styles.switchKnob} />
        </Pressable>
      </View>

      {adminFeeEnabled ? (
        <Field keyboardType="phone-pad" label="Admin fee" onChangeText={setAdminFeeAmount} value={adminFeeAmount} />
      ) : null}

      <View style={styles.field}>
        <Text style={styles.label}>Frequency</Text>
        <View style={styles.segmentedControl}>
          {(["DAILY", "WEEKLY", "MONTHLY"] as const).map((option) => (
            <AuthModeButton
              active={contributionFrequency === option}
              key={option}
              label={option.charAt(0) + option.slice(1).toLowerCase()}
              onPress={() => setContributionFrequency(option)}
            />
          ))}
        </View>
      </View>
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
          <StatusRow label="Status" value={humanizeEnum(groupDetail.group.status)} pill />
          <StatusRow label="Members" value={`${groupDetail.members.length}/${groupDetail.group.memberCap ?? "Open"}`} />
          <StatusRow label="Cycle next" value={humanizeEnum(groupDetail.cycleSummary.nextAction)} />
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
        <StatusRow label="Group" value={selectedGroup ? humanizeEnum(selectedGroup.status) : "Not selected"} />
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

// Trust Score v2 tier identity (0–1000).
// Tier colours stay in the platform's brand-blue family so the score always
// reads as "Assist", not a stoplight — progression is shown by deepening blue,
// with gold reserved for the aspirational top tier. (Was green for BUILDING,
// which looked off-brand.)
const trustTierMeta: Record<string, { emoji: string; color: string }> = {
  NEW: { emoji: "🌱", color: "#3b82f6" },
  GROWING: { emoji: "🌿", color: "#2563eb" },
  ESTABLISHED: { emoji: "🤝", color: "#1d4ed8" },
  TRUSTED: { emoji: "⭐", color: "#1e3a8a" },
  PREMIER: { emoji: "👑", color: "#bf9834" }
};

// Current Credit Commitments band → colour. Low reads calm/green, heavy reads
// amber — a signal, not a judgement.
const commitmentTierMeta: Record<string, string> = {
  MINIMAL: "#2f9e6f",
  LOW: "#2f9e6f",
  MODERATE: "#2f6fd0",
  HIGH: "#c07d1a",
  VERY_HIGH: "#b0402a"
};

// 270° arc gauge (0–1000) drawn with react-native-svg — a background track plus
// a coloured progress arc in the current tier's colour, with the score at the
// centre.
function TrustGauge({ score, color }: { score: number; color: string }) {
  const size = 208;
  const stroke = 16;
  const r = size / 2 - stroke / 2 - 6;
  const cx = size / 2;
  const cy = size / 2;
  const LO = 250;
  const HI = 1000;
  const START = -135;
  const SWEEP = 270;
  const angle = (v: number) => START + ((Math.max(LO, Math.min(HI, v)) - LO) / (HI - LO)) * SWEEP;
  const point = (a: number): [number, number] => {
    const rad = (a * Math.PI) / 180;
    return [cx + r * Math.sin(rad), cy - r * Math.cos(rad)];
  };
  const arc = (a0: number, a1: number) => {
    const [x0, y0] = point(a0);
    const [x1, y1] = point(a1);
    const large = a1 - a0 > 180 ? 1 : 0;
    return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
  };
  const valueAngle = Math.max(angle(LO) + 0.01, angle(score));
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Path d={arc(angle(LO), angle(HI))} stroke={theme.surfaceContainerLow} strokeWidth={stroke} strokeLinecap="round" fill="none" />
        <Path d={arc(angle(LO), valueAngle)} stroke={color} strokeWidth={stroke} strokeLinecap="round" fill="none" />
      </Svg>
      <Text style={styles.gaugeScore}>{score}</Text>
      <Text style={styles.gaugeUnit}>/ 1000</Text>
    </View>
  );
}

function ShareProfileCardMobile({ assistId, onSearchPress }: { assistId: string; onSearchPress: () => void }) {
  const [copiedId, setCopiedId] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const shareUrl = `${webAppUrl("")}/trust/profile/${assistId}`;
  const displayId = assistId.replace(/^AST-/, "AT");

  function copyId() {
    try {
      if (Clipboard && typeof Clipboard.setString === "function") {
        Clipboard.setString(displayId);
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 1800);
      } else {
        Alert.alert("Trust ID", displayId, [
          { text: "Copy", onPress: () => {
            try {
              Clipboard.setString(displayId);
              setCopiedId(true);
              setTimeout(() => setCopiedId(false), 1800);
            } catch { }
          }},
          { text: "Close", style: "cancel" }
        ]);
      }
    } catch (err) {
      Alert.alert("Copy Failed", "Your Trust ID is: " + displayId);
    }
  }

  function copyLink() {
    try {
      if (Clipboard && typeof Clipboard.setString === "function") {
        Clipboard.setString(shareUrl);
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 1800);
      } else {
        Alert.alert("Profile Link", shareUrl, [
          { text: "Copy", onPress: () => {
            try {
              Clipboard.setString(shareUrl);
              setCopiedLink(true);
              setTimeout(() => setCopiedLink(false), 1800);
            } catch { }
          }},
          { text: "Close", style: "cancel" }
        ]);
      }
    } catch (err) {
      Alert.alert("Copy Failed", "Your share link is: " + shareUrl);
    }
  }

  return (
    <View style={styles.shareProfileCard}>
      <View>
        <Text style={styles.shareCardLabel}>Your Assist Profile</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginVertical: 4 }}>
          <Text style={styles.shareCardId}>{displayId || "Loading..."}</Text>
          <Pressable
            onPress={copyId}
            style={{
              borderWidth: 1,
              borderColor: theme.outline,
              borderRadius: 4,
              paddingVertical: 4,
              paddingHorizontal: 8
            }}
          >
            <Text style={{ fontSize: 11, fontWeight: "600", color: theme.onSurfaceVariant }}>
              {copiedId ? "✓" : "Copy"}
            </Text>
          </Pressable>
        </View>
        <Text style={styles.shareCardHint}>Share your trust profile with others, or search to view others' trust profiles.</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Pressable
          onPress={copyLink}
          style={[styles.primaryButton, { flex: 1, minHeight: 36 }]}
        >
          <Text style={styles.primaryButtonText}>{copiedLink ? "Copied ✓" : "Copy link"}</Text>
        </Pressable>
        <Pressable
          onPress={onSearchPress}
          style={[styles.secondaryButton, { flex: 1, minHeight: 36 }]}
        >
          <Text style={styles.secondaryButtonText}>Search</Text>
        </Pressable>
      </View>
    </View>
  );
}

function ScoreCard({ score, isBusiness = false }: { score: AssistScoreResponse | null; isBusiness?: boolean }) {
  const [verificationOpen, setVerificationOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [seeMoreOpen, setSeeMoreOpen] = useState(false);
  const [searchModalOpen, setSearchModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Array<{ assistId: string; displayName: string; verified: boolean }> | null>(null);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  async function handleSearch() {
    if (!session || searchQuery.trim().length < 2) return;
    setSearchLoading(true);
    setSearchError(null);
    try {
      const data = await searchTrustProfiles(session.tokens.accessToken, searchQuery.trim());
      setSearchResults(data.results.map((r: any) => ({
        assistId: r.assistId ?? r.userId,
        displayName: r.displayName,
        verified: r.verified
      })));
    } catch (err) {
      setSearchError(err instanceof Error ? err.message : "Search failed");
      setSearchResults([]);
    } finally {
      setSearchLoading(false);
    }
  }

  if (!score) {
    return (
      <View style={styles.scoreCard}>
        <Text style={styles.cardKicker}>Trust Profile</Text>
        <Text style={styles.scoreValue}>---</Text>
      </View>
    );
  }

  const { components, creditCommitments, recommendations, improvements } = score.score;
  const currentTierIndex = verificationTierOrder.indexOf(score.score.verificationLevel);
  const recoToneColor: Record<string, string> = {
    positive: "#2f9e6f",
    caution: "#b0402a",
    neutral: "#2f6fd0"
  };
  const tierMeta = trustTierMeta[score.score.tier.key] ?? { emoji: "🌱", color: theme.primary };
  const commitmentColor = commitmentTierMeta[creditCommitments.level] ?? theme.primary;

  return (
    <View style={styles.scoreCard}>
      <ShareProfileCardMobile assistId={score.score.assistId} onSearchPress={() => setSearchModalOpen(true)} />

      <View style={styles.trustHero}>
        <Text style={styles.trustHeroCaption}>Financial Trust</Text>
        <TrustGauge score={score.score.score} color={tierMeta.color} />
        <View style={[styles.tierPill, { backgroundColor: tierMeta.color }]}>
          <Text style={styles.tierPillText}>
            {tierMeta.emoji} {score.score.tier.name}
          </Text>
        </View>
        <Text style={styles.nextTierText}>
          {score.score.nextTier
            ? `${score.score.pointsToNextTier} pts to ${score.score.nextTier.name}`
            : "Top level reached 🎉"}
        </Text>
      </View>

      <View style={styles.commitmentCard}>
        <View style={styles.commitmentHead}>
          <View style={{ flex: 1 }}>
            <Text style={styles.commitmentHeading}>Credit Commitments</Text>
          </View>
          <View style={[styles.commitmentBadge, { backgroundColor: commitmentColor }]}>
            <Text style={styles.commitmentBadgeText}>{creditCommitments.label}</Text>
          </View>
        </View>
      </View>

      {recommendations.slice(0, 1).length ? (
        <View style={styles.recoCard}>
          <Text style={styles.breakdownHeading}>Profile Insights</Text>
          {recommendations.slice(0, 1).map((reco, index) => (
            <View key={`${reco.text}-${index}`} style={styles.recoRow}>
              <View style={[styles.recoDot, { backgroundColor: recoToneColor[reco.tone] ?? theme.primary }]} />
              <Text style={styles.recoText}>{reco.text}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {improvements.slice(0, 1).length ? (
        <View style={styles.improveCard}>
          <Text style={styles.breakdownHeading}>Quick Win</Text>
          {improvements.slice(0, 1).map((step) => (
            <View key={step.id} style={styles.improveRow}>
              <View style={styles.improveRowHead}>
                <Text style={styles.improveTitle}>{step.title}</Text>
                <View style={styles.improvePointsBadge}>
                  <Text style={styles.improvePointsText}>+{step.points}</Text>
                </View>
              </View>
              <Text style={styles.improveReason}>{step.reason}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Pressable
        onPress={() => setSeeMoreOpen(!seeMoreOpen)}
        style={[
          styles.accordionTrigger,
          { marginTop: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.outlineVariant }
        ]}
      >
        <Text style={styles.accordionTitle}>See More</Text>
        <Text style={styles.accordionChevron}>{seeMoreOpen ? "−" : "+"}</Text>
      </Pressable>

      {seeMoreOpen ? (
        <>
          <View style={styles.breakdownCard}>
            <Text style={styles.breakdownHeading}>Score Components</Text>
            {[
              { label: "Identity", value: components.identityWallet, max: 150 },
              { label: "Payment History", value: components.contributionReliability, max: 320 },
              { label: "Community", value: components.communityTrust, max: 110 },
              { label: "Activity", value: components.tenureDepth, max: 70 },
              { label: "Bank", value: components.financialStability, max: 50 }
            ].map((item) => {
              const percent = Math.max(0, Math.min(100, (item.value / item.max) * 100));
              return (
                <View key={item.label} style={[styles.breakdownRow, { marginBottom: 8 }]}>
                  <View style={styles.breakdownRowHead}>
                    <Text style={styles.breakdownRowLabel}>{item.label}</Text>
                    <Text style={styles.breakdownRowValue}>
                      {item.value}
                      <Text style={styles.breakdownRowMax}> / {item.max}</Text>
                    </Text>
                  </View>
                  <View style={styles.breakdownRowTrack}>
                    <View style={[styles.breakdownRowFill, { width: `${percent}%`, backgroundColor: tierMeta.color }]} />
                  </View>
                </View>
              );
            })}
          </View>

          {recommendations.length > 1 ? (
            <View style={styles.recoCard}>
              <Text style={styles.breakdownHeading}>All Insights</Text>
              <Text style={styles.recoNote}>Based on verified activity, not an approval.</Text>
              {recommendations.map((reco, index) => (
                <View key={`${reco.text}-${index}`} style={styles.recoRow}>
                  <View style={[styles.recoDot, { backgroundColor: recoToneColor[reco.tone] ?? theme.primary }]} />
                  <Text style={styles.recoText}>{reco.text}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {improvements.length > 1 ? (
            <View style={styles.improveCard}>
              <Text style={styles.breakdownHeading}>All Next Steps</Text>
              {improvements.map((step) => (
                <View key={step.id} style={styles.improveRow}>
                  <View style={styles.improveRowHead}>
                    <Text style={styles.improveTitle}>{step.title}</Text>
                    <View style={styles.improvePointsBadge}>
                      <Text style={styles.improvePointsText}>+{step.points}</Text>
                    </View>
                  </View>
                  <Text style={styles.improveReason}>{step.reason}</Text>
                  <Text style={styles.improveEffort}>⏱ {step.effort}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.privacyCard}>
            <View style={styles.privacyIconBadge}>
              <Text style={styles.privacyIconText}>i</Text>
            </View>
            <View style={styles.privacyTextBlock}>
              <Text style={styles.privacyTitle}>Privacy Assurance</Text>
              <Text style={styles.privacyBody}>
                Assist never stores raw NIN, BVN, or document images — only the derived verification result.
              </Text>
            </View>
          </View>

          <Pressable
            onPress={() => setVerificationOpen(!verificationOpen)}
            style={styles.accordionTrigger}
          >
            <Text style={styles.accordionTitle}>Verification Framework</Text>
            <Text style={styles.accordionChevron}>{verificationOpen ? "−" : "+"}</Text>
          </Pressable>
          {verificationOpen ? (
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
          ) : null}

          <Pressable
            onPress={() => setEventsOpen(!eventsOpen)}
            style={styles.accordionTrigger}
          >
            <Text style={styles.accordionTitle}>Recent Score Events</Text>
            <Text style={styles.accordionChevron}>{eventsOpen ? "−" : "+"}</Text>
          </Pressable>
          {eventsOpen ? (
            <View style={styles.eventStrip}>
              {score.events.slice(0, 8).map((event) => (
                <View key={event.id} style={styles.eventPill}>
                  <Text style={styles.eventType}>{atsEventLabel(event.eventType)}</Text>
                  <Text style={styles.eventPoints}>
                    {(() => {
                      const pts = atsEventPoints(event.eventType, event.points);
                      return pts > 0 ? `+${pts}` : pts;
                    })()}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          <TrustExplainerAccordion />
        </>
      ) : null}

      {searchModalOpen ? (
        <Modal
          animationType="slide"
          transparent={false}
          visible={searchModalOpen}
          onRequestClose={() => setSearchModalOpen(false)}
        >
          <SafeAreaView style={{ flex: 1, backgroundColor: theme.surface }}>
            <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, gap: 8 }}>
              <Pressable onPress={() => { setSearchModalOpen(false); setSearchQuery(""); setSearchResults(null); setSearchError(null); }} style={{ padding: 8 }}>
                <Text style={{ fontSize: 18, fontWeight: "700", color: theme.onSurface }}>←</Text>
              </Pressable>
              <TextInput
                style={{
                  flex: 1,
                  fontSize: 16,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  backgroundColor: theme.outlineVariant,
                  borderRadius: 8,
                  color: theme.onSurface
                }}
                placeholder="Search Trust ID or name..."
                placeholderTextColor={theme.onSurfaceVariant}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoFocus
              />
              <Pressable
                onPress={() => {
                  if (!searchLoading && searchQuery.trim().length >= 2) {
                    handleSearch();
                  }
                }}
                style={({ pressed }) => ({
                  backgroundColor: searchLoading || searchQuery.trim().length < 2
                    ? theme.outlineVariant
                    : pressed ? theme.onPrimary : theme.primary,
                  paddingVertical: 8,
                  paddingHorizontal: 12,
                  borderRadius: 8,
                  opacity: searchLoading || searchQuery.trim().length < 2 ? 0.5 : 1
                })}
              >
                <Text style={{ color: theme.surface, fontWeight: "600", fontSize: 14 }}>
                  {searchLoading ? "..." : "Go"}
                </Text>
              </Pressable>
            </View>
            <ScrollView style={{ flex: 1, paddingHorizontal: 16 }}>
              {searchResults === null ? (
                <View style={{ paddingVertical: 40, alignItems: "center" }}>
                  <Text style={{ fontSize: 16, color: theme.onSurfaceVariant }}>Enter a Trust ID or name and press Go to search</Text>
                </View>
              ) : searchLoading ? (
                <View style={{ paddingVertical: 40, alignItems: "center" }}>
                  <Text style={{ fontSize: 16, color: theme.onSurfaceVariant }}>Searching...</Text>
                </View>
              ) : searchError ? (
                <View style={{ paddingVertical: 20 }}>
                  <Text style={{ fontSize: 14, color: theme.error ?? "#b00020" }}>{searchError}</Text>
                </View>
              ) : (
                <View style={{ paddingVertical: 16 }}>
                  <Text style={{ fontSize: 12, fontWeight: "700", color: theme.onSurfaceVariant, marginBottom: 8 }}>SEARCH RESULTS</Text>
                  {searchResults.length === 0 ? (
                    <Text style={{ fontSize: 14, color: theme.onSurfaceVariant }}>No profiles found for "{searchQuery.trim()}"</Text>
                  ) : (
                    searchResults.map((result) => (
                      <Pressable
                        key={result.assistId}
                        onPress={() => {
                          Linking.openURL(`${webAppUrl("")}/trust/profile/${result.assistId}`);
                          setSearchModalOpen(false);
                        }}
                        style={{
                          paddingVertical: 12,
                          paddingHorizontal: 12,
                          backgroundColor: theme.outlineVariant,
                          borderRadius: 8,
                          marginBottom: 8
                        }}
                      >
                        <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                          <View>
                            <Text style={{ fontSize: 14, fontWeight: "600", color: theme.onSurface }}>{result.displayName}</Text>
                            <Text style={{ fontSize: 12, color: theme.onSurfaceVariant, marginTop: 2 }}>{result.assistId}</Text>
                          </View>
                          {result.verified ? (
                            <Text style={{ fontSize: 14, color: theme.primary }}>✓</Text>
                          ) : null}
                        </View>
                      </Pressable>
                    ))
                  )}
                </View>
              )}
            </ScrollView>
          </SafeAreaView>
        </Modal>
      ) : null}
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
  onBlur?: () => void;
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
          onBlur={props.onBlur}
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
          onBlur={props.onBlur}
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

function describeTransaction(transaction: { type: string; label?: string; providerReference: string | null }) {
  if (transaction.label) {
    return transaction.label;
  }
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
  if (reference.startsWith("p2p-loan")) {
    return transaction.type === "CREDIT" ? "Lending payback received" : "Lending payback";
  }
  if (reference.startsWith("trade-credit")) {
    return transaction.type === "CREDIT" ? "Trade credit payment received" : "Trade credit payback";
  }
  return transaction.type === "CREDIT" ? "Credit" : "Debit";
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
  businessName?: string;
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
  return apiRequest<{ nextStep: string; message: string; devCode?: string }>("/auth/forgot-password", {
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
    contributionFrequency: ContributionFrequency;
    description: string;
    enforcementMode: "STANDARD";
    memberCap?: number;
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
    agreementType?: P2PAgreementType;
    borrowerEmail?: string;
    borrowerName?: string;
    /** Per-period amount for scheduled types; the whole sum for one-off types. */
    principalAmount: number;
    interestEnabled?: boolean;
    interestAmount?: number;
    /** Property address, goods, scope of work or role — depends on the type. */
    subjectReference?: string;
    depositAmount?: number;
    scheduleFrequency?: P2PScheduleFrequency;
    periodCount?: number;
    startAt?: string;
    purpose?: string;
    governingLawCountry?: string;
    /** Omitted for scheduled types — the API derives it from the last period. */
    dueAt?: string;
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

/** The list payload carries no schedule; only the detail endpoint returns one. */
async function getP2PAgreementDetail(accessToken: string, agreementId: string) {
  return apiRequest<P2PAgreementDetailResponse>(`/p2p-agreements/${agreementId}`, { accessToken });
}

async function listMyTradeCreditAgreements(accessToken: string) {
  return apiRequest<TradeCreditAgreementsMineListResponse>("/trade-credit/mine", { accessToken });
}

async function logTradeCreditReminder(accessToken: string, agreementId: string) {
  return apiRequest<TradeCreditAgreementActionResponse>(`/trade-credit/${agreementId}/reminder`, {
    accessToken,
    method: "POST"
  });
}

async function listCustomers(accessToken: string) {
  return apiRequest<CustomersListResponse>("/customers", { accessToken });
}

async function listBusinessCatalog(accessToken: string) {
  return apiRequest<BusinessCatalogListResponse>("/business-catalog", { accessToken });
}

async function importBusinessCatalog(accessToken: string, csv: string) {
  return apiRequest<CatalogImportResponse>("/business-catalog/import", {
    accessToken,
    method: "POST",
    body: JSON.stringify({ csv })
  });
}

type RecordDocumentPayload = {
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  items?: Array<{ description: string; quantity?: string; unitCost?: string }>;
  totalSold: number;
  amountPaid?: number;
  channel?: "PDF" | "WHATSAPP";
  fromScan?: boolean;
};

async function recordDocument(accessToken: string, payload: RecordDocumentPayload) {
  return apiRequest<RecordDocumentResponse>("/documents", {
    accessToken,
    method: "POST",
    body: JSON.stringify(payload)
  });
}

async function listDocuments(accessToken: string) {
  return apiRequest<DocumentsListResponse>("/documents", { accessToken });
}

async function getBusinessProfile(accessToken: string) {
  return apiRequest<BusinessProfileResponse>("/business-profile/me", { accessToken });
}

async function updateBusinessProfile(
  accessToken: string,
  input: { businessName?: string; cacNumber?: string; address?: string; logo?: string }
) {
  return apiRequest<BusinessProfileResponse>("/business-profile/me", {
    accessToken,
    method: "PUT",
    body: JSON.stringify(input)
  });
}

async function saveCustomer(
  accessToken: string,
  customer: { name: string; phone: string; email?: string; address?: string; source?: "MANUAL" | "INVOICE" | "INVOICE_SCAN" }
) {
  return apiRequest<SaveCustomerResponse>("/customers", {
    accessToken,
    method: "POST",
    body: JSON.stringify(customer)
  });
}

async function recordTradeCreditRepayment(accessToken: string, agreementId: string, amount: number) {
  return apiRequest<TradeCreditAgreementActionResponse>(`/trade-credit/${agreementId}/record-repayment`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ amount, idempotencyKey: `mobile-tc-record-${agreementId}-${Date.now()}` })
  });
}

type ProposeTradeCreditPayload = {
  buyerEmail?: string;
  buyerName?: string;
  goodsDescription: string;
  agreementType?: "GOODS" | "SERVICE";
  slaSummary?: string;
  governingLawCountry?: string;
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

async function respondToTradeCreditAgreement(accessToken: string, agreementId: string, status: "ACCEPTED" | "DECLINED") {
  return apiRequest<TradeCreditAgreementActionResponse>(`/trade-credit/${agreementId}/respond`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ status })
  });
}

async function cancelTradeCreditAgreement(accessToken: string, agreementId: string) {
  return apiRequest<TradeCreditAgreementActionResponse>(`/trade-credit/${agreementId}/cancel`, {
    accessToken,
    method: "POST"
  });
}

async function repayTradeCreditAgreement(accessToken: string, agreementId: string, amount: number) {
  return apiRequest<TradeCreditAgreementActionResponse>(`/trade-credit/${agreementId}/repay`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ amount, idempotencyKey: `mobile-tc-repay-${Date.now()}` })
  });
}

async function evaluateTradeCreditAgreement(accessToken: string, agreementId: string) {
  return apiRequest<TradeCreditAgreementActionResponse>(`/trade-credit/${agreementId}/evaluate`, {
    accessToken,
    method: "POST"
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

type MakeP2PPaymentResult = P2PAgreementActionResponse & {
  repayment?: P2PRepaymentSummary;
  shareToken?: string | null;
};

async function repayP2PAgreement(
  accessToken: string,
  agreementId: string,
  input: { amount: number; method?: P2PPaymentMethod; payerReference?: string }
) {
  return apiRequest<MakeP2PPaymentResult>(`/p2p-agreements/${agreementId}/repay`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ ...input, idempotencyKey: `mobile-p2p-repay-${Date.now()}` })
  });
}

async function confirmP2PRepayment(accessToken: string, repaymentId: string) {
  return apiRequest<MakeP2PPaymentResult>(`/p2p-agreements/repayments/${repaymentId}/confirm`, {
    accessToken,
    method: "POST"
  });
}

async function disputeP2PRepayment(accessToken: string, repaymentId: string) {
  return apiRequest<MakeP2PPaymentResult>(`/p2p-agreements/repayments/${repaymentId}/dispute`, {
    accessToken,
    method: "POST"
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

async function listVisibleGroupCycles(accessToken: string, groupId: string, isMember: boolean) {
  if (!isMember) {
    return { cycles: [] };
  }

  try {
    return await listGroupCycles(accessToken, groupId);
  } catch (caught) {
    if (caught instanceof Error && caught.message === "Only group members can view these cycles.") {
      return { cycles: [] };
    }
    throw caught;
  }
}

async function listGovernanceProposals(accessToken: string, groupId: string) {
  return apiRequest<GovernanceProposalsListResponse>(`/groups/${groupId}/governance/proposals`, { accessToken });
}

async function listVisibleGovernanceProposals(accessToken: string, groupId: string, isMember: boolean) {
  if (!isMember) {
    return { proposals: [] };
  }

  try {
    return await listGovernanceProposals(accessToken, groupId);
  } catch (caught) {
    if (caught instanceof Error && caught.message === "You are not an active member of this group.") {
      return { proposals: [] };
    }
    throw caught;
  }
}

async function castGovernanceVote(accessToken: string, proposalId: string, vote: "APPROVE" | "REJECT") {
  return apiRequest<GovernanceProposalResponse>(`/governance/proposals/${proposalId}/votes`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ vote })
  });
}

async function inviteGroupMember(accessToken: string, groupId: string, email: string, message: string) {
  return apiRequest<GroupInvitationResponse>(`/groups/${groupId}/invitations`, {
    accessToken,
    method: "POST",
    body: JSON.stringify(message.trim() ? { email: email.trim(), message: message.trim() } : { email: email.trim() })
  });
}

async function proposeMemberExit(accessToken: string, groupId: string, targetUserId: string, reason: string) {
  return apiRequest<GovernanceProposalResponse>(`/groups/${groupId}/governance/member-exit-proposals`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ targetUserId, reason: reason.trim() })
  });
}

async function proposePayoutOrder(accessToken: string, groupId: string, proposedOrder: string[]) {
  return apiRequest<GovernanceProposalResponse>(`/groups/${groupId}/governance/proposals`, {
    accessToken,
    method: "POST",
    body: JSON.stringify({ proposedOrder })
  });
}

async function getMyAssistScore(accessToken: string) {
  return apiRequest<AssistScoreResponse>("/users/me/assist-score", { accessToken });
}

async function searchTrustProfiles(accessToken: string, query: string) {
  return apiRequest<TrustSearchResponse>(`/trust/search?q=${encodeURIComponent(query)}`, { accessToken });
}

async function getPublicTrustProfile(accessToken: string | undefined, handle: string) {
  return apiRequest<PublicTrustProfileResponse>(`/trust/profile/${encodeURIComponent(handle)}`, { accessToken });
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

async function getBusinessReportApi(accessToken: string) {
  return apiRequest<MobileBusinessReport>("/business/reports", { accessToken });
}

async function getBusinessActivityApi(accessToken: string) {
  return apiRequest<{ events: MobileActivityEvent[] }>("/business/activity", { accessToken });
}

async function listBranchesApi(accessToken: string) {
  return apiRequest<{ branches: MobileBranch[]; canManage: boolean }>("/business/branches", { accessToken });
}

async function createBranchApi(
  accessToken: string,
  body: { name: string; code?: string; address?: string; creditLimit?: number | null }
) {
  return apiRequest<{ branch: MobileBranch }>("/business/branches", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function listBusinessStaffApi(accessToken: string) {
  return apiRequest<{ staff: MobileStaff[] }>("/business/staff", { accessToken });
}

async function createBusinessStaffApi(
  accessToken: string,
  body: {
    firstName: string;
    lastName: string;
    contactPhone?: string;
    password: string;
    branchId: string;
    role: "MANAGER" | "CASHIER";
  }
) {
  return apiRequest<{ staff: MobileStaff; loginId: string }>("/business/staff", {
    accessToken,
    method: "POST",
    body: JSON.stringify(body)
  });
}

async function setStaffActiveApi(accessToken: string, staffId: string, isActive: boolean) {
  return apiRequest<{ staff: MobileStaff }>(`/business/staff/${staffId}/active`, {
    accessToken,
    method: "PATCH",
    body: JSON.stringify({ isActive })
  });
}

async function updateBranchApi(
  accessToken: string,
  branchId: string,
  body: { name: string; code?: string; creditLimit?: number | null }
) {
  return apiRequest<{ branch: MobileBranch }>(`/business/branches/${branchId}`, {
    accessToken,
    method: "PUT",
    body: JSON.stringify(body)
  });
}

async function listCreditApprovalsApi(accessToken: string) {
  return apiRequest<{ agreements: MobileBranchApproval[] }>("/trade-credit/pending-approvals", { accessToken });
}

async function approveCreditApi(accessToken: string, agreementId: string) {
  return apiRequest<unknown>(`/trade-credit/${agreementId}/approve`, { accessToken, method: "POST", body: "{}" });
}

async function rejectCreditApi(accessToken: string, agreementId: string) {
  return apiRequest<unknown>(`/trade-credit/${agreementId}/reject-approval`, { accessToken, method: "POST", body: "{}" });
}

async function apiRequest<T>(
  path: string,
  options: {
    accessToken?: string;
    body?: string;
    method?: "GET" | "PATCH" | "POST" | "PUT";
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
    throw new Error(payload.error?.message ?? "The Assist API request failed.");
  }

  if (!payload.data) {
    throw new Error("The Assist API returned an empty response.");
  }

  return payload.data;
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: nativePage.backgroundColor,
    // RN's SafeAreaView only applies insets on iOS — pad the Android status
    // bar height manually so the toolbar doesn't sit under it.
    paddingTop: Platform.OS === "android" ? RNStatusBar.currentHeight ?? 0 : 0
  },
  keyboard: {
    flex: 1
  },
  container: {
    backgroundColor: nativePage.backgroundColor,
    padding: nativePage.contentPadding,
    paddingBottom: nativePage.bottomNavPadding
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
    ...nativeShadow.card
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
  authCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 20,
    gap: 24,
    marginBottom: 16,
    marginHorizontal: 0,
    padding: 28,
    shadowColor: "#001c64",
    shadowOpacity: 0.08,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    elevation: 2
  },
  authCardHeader: {
    gap: 8,
    marginBottom: 4
  },
  authCardTitle: {
    color: theme.onSurface,
    fontSize: 28,
    fontWeight: "900",
    letterSpacing: -0.5,
    lineHeight: 32
  },
  authCardSubtitle: {
    color: theme.onSurfaceVariant,
    fontSize: 15,
    fontWeight: "500",
    lineHeight: 20
  },
  authCardFields: {
    gap: 16
  },
  authPrimaryButton: {
    marginVertical: 8
  },
  authDivider: {
    backgroundColor: theme.outlineVariant,
    height: 1,
    marginVertical: 8
  },
  authFooterContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12
  },
  authFooterLinkModern: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 4
  },
  authFooterTextLink: {
    color: theme.primary,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center"
  },
  authHeaderMinimal: {
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 32,
    paddingTop: 12,
    paddingBottom: 8
  },
  authLogoText: {
    color: theme.primary,
    fontSize: 24,
    fontWeight: "900",
    letterSpacing: -0.5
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
  accountMenuPanel: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
    marginBottom: 14,
    padding: 12
  },
  accountMenuTitle: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.6,
    marginBottom: 2,
    textTransform: "uppercase"
  },
  accountMenuItem: {
    alignItems: "center",
    borderRadius: 10,
    flexDirection: "row",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 10,
    paddingVertical: 8
  },
  accountMenuMarker: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainer,
    borderRadius: 10,
    height: 32,
    justifyContent: "center",
    width: 32
  },
  accountMenuMarkerDanger: {
    backgroundColor: theme.dangerContainer
  },
  accountMenuMarkerText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "900"
  },
  accountMenuMarkerTextDanger: {
    color: theme.onDangerContainer
  },
  accountMenuItemLabel: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "900"
  },
  accountMenuItemLabelDanger: {
    color: theme.danger
  },
  accountMenuItemDetail: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    marginTop: 2
  },
  mobileMoreBackdrop: {
    backgroundColor: "rgba(0, 0, 0, 0.36)",
    flex: 1,
    justifyContent: "flex-end"
  },
  mobileMoreSheet: {
    backgroundColor: theme.surfaceContainerLowest,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    shadowColor: theme.onPrimaryContainer,
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: -4 },
    shadowRadius: 18,
    elevation: 12
  },
  mobileMoreHandle: {
    alignSelf: "center",
    backgroundColor: theme.outlineVariant,
    borderRadius: 999,
    height: 5,
    marginBottom: 12,
    width: 42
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
    marginBottom: 2
  },
  lendingSummarySub: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "600",
    marginBottom: 6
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
  paidProgressTrack: {
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 3,
    height: 6,
    marginBottom: 4,
    overflow: "hidden"
  },
  paidProgressFill: {
    backgroundColor: theme.primary,
    borderRadius: 3,
    height: "100%"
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
  depositNote: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 14,
    marginTop: -4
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
  lendingPdfLink: {
    marginTop: 12,
    paddingVertical: 4
  },
  lendingPdfLinkText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  lendingCardTapHint: {
    color: theme.primary,
    fontSize: 12,
    fontWeight: "800",
    marginTop: 12
  },

  // ----- Multi-type agreements: type picker, schedule, disclosure -----
  // A tenancy and a loan share one list now, so the type must read at a glance.
  agreementTypeChip: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 999,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4
  },
  agreementTypeChipIcon: {
    color: theme.onPrimaryContainer,
    fontSize: 11
  },
  agreementTypeChipText: {
    color: theme.onPrimaryContainer,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.4
  },
  agreementRoleLine: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 8
  },
  agreementScheduleSummary: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2
  },
  agreementTypeList: {
    gap: 10
  },
  agreementTypeOption: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14
  },
  agreementTypeOptionIcon: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 12,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  agreementTypeOptionIconText: {
    color: theme.onPrimaryContainer,
    fontSize: 17,
    fontWeight: "800"
  },
  agreementTypeOptionLabel: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "800"
  },
  agreementTypeOptionTagline: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginTop: 2
  },
  agreementTypeOptionChevron: {
    color: theme.onSurfaceVariant,
    fontSize: 20
  },
  agreementTypeSwitch: {
    alignSelf: "flex-start",
    borderColor: theme.outlineVariant,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  agreementTypeSwitchText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  agreementFieldHint: {
    color: theme.onSurfaceVariant,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 4
  },
  agreementSegmentedLabel: {
    color: theme.onSurface,
    fontSize: 12,
    fontWeight: "800",
    marginBottom: 6
  },
  // Payment-method picker: radio rows for wallet vs paid-outside-Assist.
  payMethodOption: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 12
  },
  payMethodOptionActive: {
    backgroundColor: theme.primaryContainer,
    borderColor: theme.primary
  },
  payMethodRadio: {
    borderColor: theme.outline,
    borderRadius: 9,
    borderWidth: 2,
    height: 18,
    width: 18
  },
  payMethodRadioOn: {
    backgroundColor: theme.primary,
    borderColor: theme.primary
  },
  payMethodLabel: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600"
  },
  confirmPaymentBlock: {
    backgroundColor: theme.warningContainer,
    borderRadius: 12,
    gap: 4,
    marginTop: 12,
    padding: 14
  },
  confirmPaymentTitle: {
    color: theme.onWarningContainer,
    fontSize: 14,
    fontWeight: "800"
  },
  confirmPaymentMeta: {
    color: theme.onWarningContainer,
    fontSize: 12,
    marginBottom: 6
  },
  receiptBadge: {
    backgroundColor: theme.primary,
    borderRadius: 999,
    color: theme.onPrimary,
    fontSize: 12,
    fontWeight: "800",
    overflow: "hidden",
    paddingHorizontal: 12,
    paddingVertical: 6
  },
  receiptNumber: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "700"
  },
  receiptAmountBox: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    gap: 2,
    marginTop: 10,
    padding: 16
  },
  receiptAmountValue: {
    color: theme.onSurface,
    fontSize: 28,
    fontWeight: "800"
  },
  // 2-3 cadence choices read better as visible segments than a picker you must
  // open to see what's inside.
  agreementSegmented: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 4,
    padding: 4
  },
  agreementSegment: {
    alignItems: "center",
    borderRadius: 9,
    flex: 1,
    justifyContent: "center",
    minHeight: 36
  },
  agreementSegmentActive: {
    backgroundColor: theme.primary
  },
  agreementSegmentText: {
    color: theme.onSurfaceVariant,
    fontSize: 12.5,
    fontWeight: "700"
  },
  agreementSegmentTextActive: {
    color: theme.onPrimary
  },
  agreementDisclosure: {
    alignItems: "center",
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderStyle: "dashed",
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  agreementDisclosureText: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "700"
  },
  agreementDisclosurePanel: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    marginTop: 10,
    padding: 14
  },
  agreementSummaryStrip: {
    backgroundColor: theme.primaryContainer,
    borderRadius: 12,
    flexDirection: "row",
    gap: 14,
    marginTop: 14,
    padding: 14
  },
  agreementSummaryLabel: {
    color: theme.onPrimaryContainer,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    opacity: 0.75
  },
  agreementSummaryValue: {
    color: theme.onPrimaryContainer,
    fontSize: 14,
    fontWeight: "800",
    marginTop: 2
  },
  agreementFootNote: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 12
  },
  agreementAcceptNote: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 14
  },
  // Per-period rows: "year 2 paid on the anniversary" is the tenant trust
  // signal, and it only exists if each period is shown settled on its own.
  agreementScheduleBlock: {
    borderTopColor: theme.outlineVariant,
    borderTopWidth: 1,
    marginTop: 16,
    paddingTop: 14
  },
  agreementScheduleHeading: {
    color: theme.onSurface,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 10
  },
  agreementScheduleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    paddingVertical: 8
  },
  agreementScheduleDot: {
    borderRadius: 5,
    height: 10,
    width: 10
  },
  agreementScheduleRowTitle: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  agreementScheduleRowMeta: {
    color: theme.onSurfaceVariant,
    fontSize: 11.5,
    marginTop: 1
  },
  agreementScheduleStatus: {
    fontSize: 10.5,
    fontWeight: "800",
    letterSpacing: 0.4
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
  tradeCreateModalBackdrop: {
    backgroundColor: "rgba(0, 0, 0, 0.42)",
    flex: 1,
    justifyContent: "flex-end",
    padding: 14
  },
  tradeReviewModalBackdrop: {
    backgroundColor: "rgba(0, 0, 0, 0.42)",
    flex: 1,
    justifyContent: "center",
    paddingBottom: nativePage.bottomNavPadding,
    paddingHorizontal: 14,
    paddingTop: 28
  },
  tradeReviewModalScroll: {
    maxHeight: "82%",
    width: "100%"
  },
  tradeReviewModalScrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    paddingVertical: 12
  },
  tradeCreateModalSheet: {
    maxHeight: "88%"
  },
  tradeCreateModalContent: {
    paddingTop: 18
  },
  tradeCreditListToolbar: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    marginBottom: 12
  },
  tradeCreditToolbarFilters: {
    flex: 1,
    marginHorizontal: -20
  },
  tradeCreditCreateButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12
  },
  tradeCreditCreateButtonIcon: {
    color: theme.onPrimary,
    fontSize: 18,
    fontWeight: "900",
    lineHeight: 20
  },
  tradeCreditCreateButtonText: {
    color: theme.onPrimary,
    fontSize: 11,
    fontWeight: "900"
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
  // Centered, z-indexed success overlay (SuccessModal).
  successOverlay: {
    alignItems: "center",
    backgroundColor: "rgba(11,31,51,0.5)",
    flex: 1,
    justifyContent: "center",
    padding: 24
  },
  successCard: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 22,
    gap: 8,
    padding: 24,
    width: "100%"
  },
  successMark: {
    alignItems: "center",
    backgroundColor: theme.successContainer,
    borderRadius: 28,
    height: 56,
    justifyContent: "center",
    marginBottom: 4,
    width: 56
  },
  successMarkText: {
    color: theme.onSuccessContainer,
    fontSize: 26,
    fontWeight: "900"
  },
  successKicker: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.6,
    textTransform: "uppercase"
  },
  successTitle: {
    color: theme.onSurface,
    fontSize: 19,
    fontWeight: "900",
    textAlign: "center"
  },
  successBody: {
    color: theme.onSurfaceVariant,
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 8,
    textAlign: "center"
  },
  successButton: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 999,
    marginTop: 8,
    paddingVertical: 13,
    width: "100%"
  },
  successButtonText: {
    color: theme.onPrimary,
    fontSize: 14,
    fontWeight: "800"
  },
  successButtonGhost: {
    alignItems: "center",
    marginTop: 8,
    paddingVertical: 11,
    width: "100%"
  },
  successButtonGhostText: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "700"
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
  tradeReviewModalCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 18,
    borderWidth: 1,
    gap: 14,
    padding: 18
  },
  tradeReviewGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  tradeReviewCell: {
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 12,
    flexBasis: "45%",
    flexGrow: 1,
    padding: 12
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
  catalogHint: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginBottom: 8
  },
  catalogSuggestions: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 10,
    marginTop: -2,
    overflow: "hidden"
  },
  catalogSuggestionRow: {
    alignItems: "center",
    borderBottomColor: theme.outlineVariant,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  catalogSuggestionName: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 13.5,
    fontWeight: "600"
  },
  catalogSuggestionPrice: {
    color: theme.onSurfaceVariant,
    fontSize: 12.5,
    marginLeft: 10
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
  groupReqHint: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    marginBottom: 8,
    marginTop: 2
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
  groupReqChipNeutral: {
    backgroundColor: theme.surfaceContainerHigh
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
  dashHeroCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 4,
    padding: 18
  },
  dashHeroTop: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  dashHeroEyebrow: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "900",
    letterSpacing: 0.8,
    marginBottom: 4
  },
  dashHeroGreeting: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "900"
  },
  dashTierRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    marginTop: 6
  },
  dashTierDot: {
    borderRadius: 4,
    height: 8,
    width: 8
  },
  dashTierText: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "700"
  },
  dashScoreBadge: {
    alignItems: "center",
    backgroundColor: theme.primary,
    borderRadius: 16,
    minWidth: 84,
    paddingHorizontal: 16,
    paddingVertical: 10
  },
  dashScoreValue: {
    color: theme.onPrimary,
    fontSize: 26,
    fontWeight: "900"
  },
  dashScoreLabel: {
    color: theme.primaryContainer,
    fontSize: 10,
    fontWeight: "800",
    marginTop: 2
  },
  dashStatRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 16
  },
  dashStatTile: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 14,
    flex: 1,
    paddingVertical: 14
  },
  dashStatValue: {
    color: theme.onSurface,
    fontSize: 22,
    fontWeight: "900"
  },
  dashStatLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "700",
    marginTop: 4
  },
  dashVerifyNudge: {
    backgroundColor: theme.warningContainer,
    borderRadius: 12,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  dashVerifyNudgeText: {
    color: theme.onWarningContainer,
    fontSize: 13,
    fontWeight: "800",
    textAlign: "center"
  },
  dashGroupHint: {
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 12,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  dashGroupHintText: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "700"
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
  businessDebtorAmount: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "900"
  },
  businessDebtorHint: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800"
  },
  businessDebtorName: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 13,
    fontWeight: "900"
  },
  businessDebtorSummary: {
    gap: 7
  },
  businessDebtorSummaryRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between"
  },
  businessDebtFill: {
    backgroundColor: theme.primary,
    borderRadius: 999,
    height: "100%"
  },
  businessDebtTrack: {
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 999,
    height: 7,
    overflow: "hidden"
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
  shareProfileCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8
  },
  shareCardLabel: {
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.5,
    color: theme.onSurfaceVariant,
    marginBottom: 4
  },
  shareCardId: {
    fontSize: 15,
    fontWeight: "700",
    color: theme.onSurface,
    fontFamily: "monospace",
    marginBottom: 6,
    letterSpacing: 0.08
  },
  shareCardHint: {
    fontSize: 12,
    color: theme.onSurfaceVariant,
    lineHeight: 16
  },
  accordionTrigger: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 12,
    paddingHorizontal: 0,
    marginBottom: 8
  },
  accordionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: theme.onSurface
  },
  accordionChevron: {
    fontSize: 18,
    fontWeight: "800",
    color: theme.onSurfaceVariant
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
    gap: 10,
    paddingVertical: 8
  },
  trustHeroCaption: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 1.2
  },
  gaugeScore: {
    color: theme.onSurface,
    fontSize: 54,
    fontWeight: "900",
    letterSpacing: -1
  },
  gaugeUnit: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "800",
    marginTop: -2
  },
  tierPill: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: -4
  },
  tierPillText: {
    color: "#ffffff",
    fontSize: 16,
    fontWeight: "900"
  },
  nextTierText: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "800"
  },
  breakdownCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 14
  },
  commitmentCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 8
  },
  commitmentHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  commitmentHeading: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "900",
    flexShrink: 1
  },
  commitmentBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 4
  },
  commitmentBadgeText: {
    color: "#ffffff",
    fontSize: 13,
    fontWeight: "900"
  },
  commitmentBody: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "600"
  },
  commitmentFootnote: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17
  },
  recoCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 10
  },
  recoNote: {
    color: theme.onSurfaceVariant,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: -2
  },
  recoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10
  },
  recoDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    marginTop: 6
  },
  recoText: {
    flex: 1,
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 19
  },
  improveCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 16,
    padding: 18,
    gap: 14
  },
  improveRow: {
    gap: 6
  },
  improveRowHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10
  },
  improveTitle: {
    flex: 1,
    color: theme.onSurface,
    fontSize: 14.5,
    fontWeight: "800"
  },
  improvePointsBadge: {
    backgroundColor: theme.primaryContainer,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3
  },
  improvePointsText: {
    color: theme.primary,
    fontSize: 13,
    fontWeight: "800"
  },
  improveReason: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 18
  },
  improveEffort: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  breakdownHeading: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "900"
  },
  breakdownRow: {
    gap: 6
  },
  breakdownRowHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between"
  },
  breakdownRowLabel: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "700",
    flex: 1
  },
  breakdownRowValue: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "900"
  },
  breakdownRowMax: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  breakdownRowTrack: {
    height: 8,
    borderRadius: 999,
    backgroundColor: theme.surfaceContainerLow,
    overflow: "hidden"
  },
  breakdownRowFill: {
    height: "100%",
    borderRadius: 999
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
    gap: 12
  },
  groupsSection: {
    gap: 14,
    marginBottom: 16
  },
  workspaceWrap: {
    gap: 14,
    marginTop: 8
  },
  wsTabBar: {
    backgroundColor: theme.surface,
    borderColor: theme.outlineVariant,
    borderWidth: 1,
    borderRadius: 12,
    padding: 4
  },
  wsTabBarContent: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 4
  },
  wsTab: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 9,
    position: "relative"
  },
  wsTabActive: { backgroundColor: theme.primary },
  wsTabText: { color: theme.onSurfaceVariant, fontSize: 12.5, fontWeight: "800" },
  wsTabTextActive: { color: theme.onPrimary },
  wsTabBadge: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: 10,
    backgroundColor: theme.outlineVariant,
    alignItems: "center",
    justifyContent: "center"
  },
  wsTabBadgeActive: { backgroundColor: "rgba(255,255,255,0.28)" },
  wsTabBadgeText: { color: theme.onSurfaceVariant, fontSize: 10, fontWeight: "800" },
  wsTabBadgeTextActive: { color: theme.onPrimary },
  workspaceSection: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    padding: 14
  },
  workspaceAdminSection: {
    backgroundColor: theme.primaryContainer,
    borderColor: theme.primary
  },
  workspaceSectionHead: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 2
  },
  workspaceSectionTitle: {
    color: theme.onSurface,
    fontSize: 15,
    fontWeight: "700"
  },
  workspaceSectionCount: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    fontWeight: "600"
  },
  workspaceRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    paddingVertical: 4
  },
  workspaceAvatar: {
    alignItems: "center",
    backgroundColor: theme.primaryContainer,
    borderRadius: 16,
    height: 32,
    justifyContent: "center",
    width: 32
  },
  workspaceAvatarText: {
    color: theme.onPrimaryContainer,
    fontSize: 14,
    fontWeight: "700"
  },
  workspaceRowTitle: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "600"
  },
  workspaceRowSub: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 17
  },
  workspaceBadgeAdmin: {
    backgroundColor: theme.primary,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  workspaceBadgeAdminText: {
    color: theme.onPrimary,
    fontSize: 11,
    fontWeight: "700"
  },
  workspaceCollectBanner: {
    backgroundColor: theme.successContainer,
    borderRadius: 12,
    gap: 2,
    padding: 12
  },
  workspaceCollectLabel: {
    color: theme.onSuccessContainer,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.5
  },
  workspaceCollectName: {
    color: theme.onSuccessContainer,
    fontSize: 18,
    fontWeight: "800"
  },
  workspaceMini: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.3,
    marginTop: 6,
    textTransform: "uppercase"
  },
  workspaceDot: {
    borderRadius: 5,
    height: 10,
    width: 10
  },
  workspaceDotPaid: {
    backgroundColor: theme.success
  },
  workspaceDotPending: {
    backgroundColor: theme.warning
  },
  workspacePayStatus: {
    fontSize: 12,
    fontWeight: "700"
  },
  workspacePaid: {
    color: theme.success,
    fontSize: 13,
    fontWeight: "700"
  },
  workspacePending: {
    color: theme.warning,
    fontSize: 13,
    fontWeight: "700"
  },
  workspaceHint: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontStyle: "italic",
    marginTop: 4
  },
  workspaceCycleBadge: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 14,
    height: 28,
    justifyContent: "center",
    width: 28
  },
  workspaceCycleBadgeText: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  workspaceLiveDot: {
    backgroundColor: theme.warningContainer,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  workspaceLiveDotText: {
    color: theme.onWarningContainer,
    fontSize: 11,
    fontWeight: "700"
  },
  workspaceVoteRow: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
    padding: 12
  },
  workspaceBadgeDone: {
    backgroundColor: theme.successContainer,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  workspaceBadgeDoneText: {
    color: theme.onSuccessContainer,
    fontSize: 11,
    fontWeight: "700"
  },
  workspaceBadgeVote: {
    backgroundColor: theme.primary,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  workspaceBadgeVoteText: {
    color: theme.onPrimary,
    fontSize: 12,
    fontWeight: "700"
  },
  voteModalCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 18,
    gap: 10,
    margin: 24,
    marginTop: "auto",
    marginBottom: "auto",
    padding: 20
  },
  voteModalTitle: {
    color: theme.onSurface,
    fontSize: 18,
    fontWeight: "800"
  },
  voteTallyRow: {
    flexDirection: "row",
    gap: 10,
    marginVertical: 6
  },
  voteTallyCell: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderRadius: 10,
    flex: 1,
    paddingVertical: 10
  },
  voteTallyNum: {
    color: theme.onSurface,
    fontSize: 20,
    fontWeight: "800"
  },
  voteButtonRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 4
  },
  voteApprove: {
    alignItems: "center",
    backgroundColor: theme.success,
    borderRadius: 12,
    flex: 1,
    paddingVertical: 14
  },
  voteApproveText: {
    color: theme.onSuccess,
    fontSize: 15,
    fontWeight: "700"
  },
  voteReject: {
    alignItems: "center",
    backgroundColor: theme.danger,
    borderRadius: 12,
    flex: 1,
    paddingVertical: 14
  },
  voteRejectText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700"
  },
  workspaceAdminForm: {
    backgroundColor: theme.surfaceContainerLowest,
    borderRadius: 12,
    gap: 8,
    marginTop: 8,
    padding: 12
  },
  workspaceChoice: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 12
  },
  workspaceChoiceActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary
  },
  workspaceChoiceText: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  workspaceChoiceTextActive: {
    color: theme.onPrimary
  },
  workspaceMemberPick: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12
  },
  workspaceMemberPickActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary
  },
  workspaceOrderRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    paddingVertical: 4
  },
  workspaceOrderNum: {
    color: theme.onSurfaceVariant,
    fontSize: 14,
    fontWeight: "800",
    width: 18
  },
  workspaceOrderBtn: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 8,
    height: 32,
    justifyContent: "center",
    width: 32
  },
  workspaceOrderBtnText: {
    color: theme.onSurface,
    fontSize: 13,
    fontWeight: "700"
  },
  inviteLinkBox: {
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 10,
    borderWidth: 1,
    marginVertical: 6,
    padding: 12
  },
  inviteLinkText: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    lineHeight: 18
  },
  inviteWaButton: {
    alignItems: "center",
    backgroundColor: "#25D366",
    borderRadius: 12,
    paddingVertical: 14
  },
  inviteWaButtonText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "700"
  },
  groupsIntro: {
    color: theme.onSurfaceVariant,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 4
  },
  groupModalBackdrop: {
    backgroundColor: "rgba(11,31,51,0.45)",
    flex: 1,
    justifyContent: "flex-end"
  },
  groupModalCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    maxHeight: "85%",
    paddingBottom: 24,
    paddingHorizontal: 18,
    paddingTop: 16
  },
  groupModalHeader: {
    alignItems: "center",
    borderBottomColor: theme.outlineVariant,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    marginBottom: 12,
    paddingBottom: 12
  },
  groupModalTitle: {
    color: theme.onSurface,
    flex: 1,
    fontSize: 17,
    fontWeight: "900"
  },
  groupModalScrollContent: {
    paddingBottom: 8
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
  // Clean group card, matching web (no highlight background, left status stripe).
  groupCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    marginBottom: 12,
    overflow: "hidden"
  },
  groupCardStripe: {
    width: 5
  },
  groupCardBody: {
    flex: 1,
    padding: 16
  },
  groupCardStatusRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8
  },
  groupCardStatus: {
    fontSize: 11,
    fontWeight: "900",
    letterSpacing: 0.5
  },
  groupCardFrequency: {
    color: theme.onSurfaceVariant,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.4
  },
  groupCardName: {
    color: theme.onSurface,
    fontSize: 18,
    fontWeight: "900",
    marginBottom: 12
  },
  groupCardEyebrow: {
    color: theme.onSurfaceVariant,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6
  },
  groupCardAmountRow: {
    alignItems: "baseline",
    flexDirection: "row",
    gap: 6,
    marginBottom: 14,
    marginTop: 2
  },
  groupCardAmount: {
    color: theme.onSurface,
    fontSize: 22,
    fontWeight: "900"
  },
  groupCardPer: {
    color: theme.onSurfaceVariant,
    fontSize: 12
  },
  groupCardMembersRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6
  },
  groupCardMembersLabel: {
    color: theme.onSurfaceVariant,
    fontSize: 12,
    fontWeight: "700"
  },
  groupCardTrack: {
    backgroundColor: theme.surfaceContainerHigh,
    borderRadius: 3,
    height: 6,
    overflow: "hidden"
  },
  groupCardFill: {
    backgroundColor: theme.primary,
    borderRadius: 3,
    height: "100%"
  },
  groupMarketCard: {
    backgroundColor: theme.surfaceContainerLowest,
    borderColor: theme.outlineVariant,
    borderRadius: 14,
    borderWidth: 1,
    elevation: 2,
    gap: 12,
    overflow: "hidden",
    padding: 16,
    shadowColor: "#001c64",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8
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
  toggleRow: {
    alignItems: "center",
    backgroundColor: theme.surfaceContainerLow,
    borderColor: theme.outlineVariant,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 12
  },
  toggleRowCopy: {
    flex: 1,
    gap: 2
  },
  toggleRowLabel: {
    color: theme.onSurface,
    fontSize: 14,
    fontWeight: "900"
  },
  // Switch: knob sits left when off, right when on (track justifyContent),
  // and the track colour flips to primary — a tap toggles both.
  switchTrack: {
    alignItems: "center",
    backgroundColor: theme.outlineVariant,
    borderRadius: 999,
    flexDirection: "row",
    height: 30,
    justifyContent: "flex-start",
    paddingHorizontal: 3,
    width: 52
  },
  switchTrackOn: {
    backgroundColor: theme.primary,
    justifyContent: "flex-end"
  },
  switchKnob: {
    backgroundColor: "#ffffff",
    borderRadius: 12,
    elevation: 2,
    height: 24,
    width: 24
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
