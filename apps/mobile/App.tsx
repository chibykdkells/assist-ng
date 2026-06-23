import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  KeyboardAvoidingView,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Platform,
  Pressable,
  SafeAreaView,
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
    | "p2p";
type AuthMode = "login" | "register" | "verify";
type MobileTab = "home" | "trust" | "history" | "groups" | "profile" | "settings" | "support" | "lending" | "reports";

type MobileTabDef = { id: MobileTab; label: string; icon: string };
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

const apiBaseUrl = "http://192.168.100.4:3007/api";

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
  outlineVariant: "#c8d6e5"
};

// Mirrors the `reportCategories` value export in @assist/shared — defined
// locally because Metro cannot resolve runtime (non type-only) imports
// from that workspace package, unlike tsc which resolves it fine.
const reportCategories: ReportCategory[] = ["FRAUD", "PAYMENT_DISPUTE", "HARASSMENT", "MISCONDUCT", "OTHER"];
// Four primary tabs at the footer (icon + text). The fifth/sixth screens
// (Ledger, Settings, Support, Account) live in the overflow drawer behind
// the hamburger at the top-left.
function mobileTabsForRole(role: UserRole): MobileTabDef[] {
  const groupsLabel = role === "COOPERATIVE_ADMIN" ? "Circles" : role === "GROUP_ADMIN" ? "Sales" : "Groups";
  return [
    { id: "home", label: "Home", icon: "⌂" },
    { id: "trust", label: "Trust", icon: "✓" },
    { id: "groups", label: groupsLabel, icon: "◉" },
    { id: "profile", label: "Profile", icon: "◐" },
  ];
}

function mobileOverflowFor(role: UserRole): MobileTabDef[] {
  const lendingLabel = role === "GROUP_ADMIN" ? "Trade Agreements" : "Personal Lending";
  return [
    { id: "profile", label: "Account", icon: "👤" },
    { id: "lending", label: lendingLabel, icon: "↔" },
    { id: "reports", label: "My Reports", icon: "!" },
    { id: "history", label: "Ledger", icon: "▤" },
    { id: "settings", label: "Settings", icon: "⚙" },
    { id: "support", label: "Support", icon: "?" },
  ];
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
  const [mobileTab, setMobileTab] = useState<MobileTab>("home");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [email, setEmail] = useState("admin@assist.local");
  const [phone, setPhone] = useState("+2348012345678");
  const [firstName, setFirstName] = useState("Assist NG");
  const [lastName, setLastName] = useState("Member");
  const [password, setPassword] = useState("Password123!");
  const [selectedAccountRole, setSelectedAccountRole] = useState<AccountRole>("INDIVIDUAL_USER");
  const [headlineIndex, setHeadlineIndex] = useState(0);
  const [verificationToken, setVerificationToken] = useState("1234");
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
      nextMyP2PAgreements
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
      listMyP2PAgreements(accessToken)
    ]);
    setCooperatives(nextCooperatives);
    setMyCooperativeInvitations(nextMyCooperativeInvitations);
    setMyReports(nextMyReports);
    setMyP2PAgreements(nextMyP2PAgreements);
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
                <Text style={styles.greetingHello}>Welcome back,</Text>
                <Text style={styles.greetingName}>{session.user.firstName} {session.user.lastName}</Text>
              </View>
              <View style={styles.toolbar}>
                <Pressable
                  accessibilityLabel="Open menu"
                  accessibilityRole="button"
                  onPress={() => setMobileMenuOpen((open) => !open)}
                  style={styles.mobileHamburger}
                >
                  <Text style={styles.mobileHamburgerIcon}>{mobileMenuOpen ? "✕" : "≡"}</Text>
                </Pressable>
                <View style={{ flex: 1, paddingHorizontal: 12 }}>
                  <Text style={styles.toolbarLabel}>{accountRoleLabel(session.user.role)}</Text>
                  <Text style={styles.toolbarAccountType}>{session.user.email}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={onSignOut}
                  style={styles.secondaryButton}
                >
                  <Text style={styles.secondaryButtonText}>Sign out</Text>
                </Pressable>
              </View>
              {mobileMenuOpen ? (
                <View style={styles.mobileOverflowMenu}>
                  <Text style={styles.mobileOverflowTitle}>More</Text>
                  {overflowMobileTabs.map((tab) => (
                    <Pressable
                      accessibilityRole="button"
                      key={tab.label}
                      onPress={() => { onSelectMobileTab(tab.id); setMobileMenuOpen(false); }}
                      style={[styles.mobileOverflowItem, mobileTab === tab.id && styles.mobileOverflowItemActive]}
                    >
                      <Text style={styles.mobileOverflowIcon}>{tab.icon}</Text>
                      <Text style={[styles.mobileOverflowText, mobileTab === tab.id && styles.mobileTabTextActive]}>
                        {tab.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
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
              {session.user.role === "GROUP_ADMIN" ? (
                <BusinessVerificationWorkflow score={assistScore?.score.score ?? 33} />
              ) : session.user.role === "COOPERATIVE_ADMIN" ? (
                <CooperativeVerificationWorkflow />
              ) : null}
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

              {mobileTab === "history" ? (
                <PaymentReceiptDetail />
              ) : null}

              {mobileTab === "settings" ? (
                <View style={styles.mobileOverflowMenu}>
                  <Text style={styles.mobileOverflowTitle}>Settings</Text>
                  <Text style={styles.body}>Notification preferences, security, and account settings will live here.</Text>
                </View>
              ) : null}

              {mobileTab === "support" ? (
                <View style={styles.mobileOverflowMenu}>
                  <Text style={styles.mobileOverflowTitle}>Support</Text>
                  <Text style={styles.body}>Help articles and contact channels will live here.</Text>
                </View>
              ) : null}

              {mobileTab === "home" ? (
                <>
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
                  <Text style={styles.body}>
                    Access your ATS score, wallet, trust profile, groups, and verification history.
                  </Text>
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
                  <Pressable accessibilityRole="button" style={styles.authFooterLink}>
                    <Text style={styles.authFooterTextStrong}>Forgot password?</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" onPress={() => { setAuthMode("register"); setRegisterStep("type"); }} style={styles.authFooterLink}>
                    <Text style={styles.authFooterText}>
                      New to ASSIST? <Text style={styles.authFooterTextStrong}>Create an account</Text>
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
        <View style={styles.mobileTabBar}>
          {primaryMobileTabs.map((tab) => {
            const active = mobileTab === tab.id;
            return (
              <Pressable
                accessibilityRole="button"
                key={tab.id}
                onPress={() => onSelectMobileTab(tab.id)}
                style={styles.mobileTabButton}
              >
                <Text style={[styles.mobileTabIcon, active && styles.mobileTabTextActive]}>{tab.icon}</Text>
                <Text style={[styles.mobileTabText, active && styles.mobileTabTextActive]}>{tab.label}</Text>
              </Pressable>
            );
          })}
        </View>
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
        <Pressable accessibilityRole="button" onPress={() => onNavigate("history")} style={styles.walletHeroPrimaryAction}>
          <Text style={styles.walletHeroPrimaryActionText}>Fund wallet</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("history")} style={styles.walletHeroGhostAction}>
          <Text style={styles.walletHeroGhostActionText}>Withdraw</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onNavigate("history")} style={styles.walletHeroGhostAction}>
          <Text style={styles.walletHeroGhostActionText}>History</Text>
        </Pressable>
      </View>
      <Text style={styles.walletHeroFootnote}>
        {accountType === "BUSINESS" ? "Trade settlements and payouts" : "Fund contributions, lending, and payouts"}
      </Text>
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
        <Pressable accessibilityRole="button" onPress={() => onNavigate("history")} style={styles.dashboardActionPrimary}>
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

function BusinessVerificationWorkflow({ score }: { score: number }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardKicker}>Business verification</Text>
      <Text style={styles.cardTitle}>Corporate Identity</Text>
      <StatusRow label="Step" value="1 of 3" />
      <Field label="Company Registration Number (RC)" onChangeText={() => undefined} value="RC-1234567" />
      <View style={styles.uploadPanel}>
        <Text style={styles.uploadIcon}>^</Text>
        <Text style={styles.cardTitle}>Drop certificate here</Text>
        <Text style={styles.emptyText}>Maximum file size: 10MB (PDF, PNG, JPG)</Text>
      </View>
      <View style={styles.verificationScoreRing}>
        <Text style={styles.businessMetricValue}>{score}/100</Text>
        <Text style={styles.emptyText}>Estimated Trust Score</Text>
      </View>
      <Pressable accessibilityRole="button" style={styles.primaryButton}>
        <Text style={styles.primaryButtonText}>Continue Verification</Text>
      </Pressable>
    </View>
  );
}

function CooperativeVerificationWorkflow() {
  return (
    <View style={styles.card}>
      <Text style={styles.cardKicker}>Cooperative verification</Text>
      <Text style={styles.cardTitle}>Governance & Circle Validation</Text>
      <StatusRow label="Step" value="1 of 3" />
      <Field label="Registration / society number" onChangeText={() => undefined} value="COOP-2026-001" />
      <View style={styles.uploadPanel}>
        <Text style={styles.uploadIcon}>^</Text>
        <Text style={styles.cardTitle}>Upload bylaws or registration certificate</Text>
        <Text style={styles.emptyText}>PDF, PNG or JPG. Used to verify member governance authority.</Text>
      </View>
      <StatusRow label="Target access" value="Transparent Contribution Circles" />
      <Pressable accessibilityRole="button" style={styles.primaryButton}>
        <Text style={styles.primaryButtonText}>Continue Cooperative Review</Text>
      </Pressable>
    </View>
  );
}

function PaymentReceiptDetail() {
  return (
    <View style={styles.businessDashboard}>
      <View style={styles.card}>
        <Text style={styles.cardKicker}>Back to History</Text>
        <Text style={styles.cardTitle}>Receipt for Invoice #AS-992-LW</Text>
        <View style={styles.dashboardActionGrid}>
          <Pressable accessibilityRole="button" style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Print Receipt</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={styles.primaryButton}>
            <Text style={styles.primaryButtonText}>Download PDF</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.receiptPanel}>
        <Text style={styles.cardKicker}>Transaction Status</Text>
        <Text style={styles.receiptStatus}>Settle & Audited</Text>
        <StatusRow label="Total Amount Paid" value="NGN 303,000.00" />
        <StatusRow label="Sender" value="Global Logistics Ltd." />
        <StatusRow label="Recipient" value="Port Authority Services" />
        <StatusRow label="Description" value="Quarterly maintenance fee and priority clearing services." />
      </View>
      <View style={styles.growthToolkit}>
        <Text style={styles.growthTitle}>ATS Impact</Text>
        <Text style={styles.growthBody}>This timely transaction positively influenced your trust rating.</Text>
        <Text style={styles.receiptBoost}>+2 point increase</Text>
      </View>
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
            <Field label="Date of birth" onChangeText={setDateOfBirth} value={dateOfBirth} />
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
          {walletTransactions.transactions.slice(0, 5).map((transaction) => (
            <View key={transaction.id} style={styles.transactionRow}>
              <View
                style={[
                  styles.transactionIcon,
                  transaction.type === "CREDIT" ? styles.transactionIconCredit : styles.transactionIconDebit
                ]}
              >
                <Text style={styles.transactionIconText}>{transaction.type === "CREDIT" ? "+" : "-"}</Text>
              </View>
              <View style={styles.transactionDetails}>
                <Text style={styles.transactionTitle}>
                  {describeTransaction(transaction)}
                </Text>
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
          ))}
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

      <Field label="Search Groups" onChangeText={setSearch} value={search} />
      <View style={styles.groupFilterRow}>
        {[
          { label: "All", value: "ALL" },
          { label: "Daily", value: "DAILY" },
          { label: "Weekly", value: "WEEKLY" },
          { label: "Monthly", value: "MONTHLY" }
        ].map((filter) => (
          <Pressable
            accessibilityRole="button"
            key={filter.value}
            onPress={() => setFrequencyFilter(filter.value as typeof frequencyFilter)}
            style={[styles.groupFilterChip, frequencyFilter === filter.value && styles.groupFilterChipActive]}
          >
            <Text style={[styles.groupFilterChipText, frequencyFilter === filter.value && styles.groupFilterChipTextActive]}>
              {filter.label}
            </Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.groupFilterRow}>
        {[
          { label: "All Tiers", value: "ALL" },
          { label: "Standard", value: "STANDARD" },
          { label: "Enhanced", value: "ENHANCED" },
          { label: "Premium", value: "PREMIUM_TRUST" }
        ].map((filter) => (
          <Pressable
            accessibilityRole="button"
            key={filter.value}
            onPress={() => setTierFilter(filter.value as typeof tierFilter)}
            style={[styles.groupFilterChip, tierFilter === filter.value && styles.groupFilterChipActive]}
          >
            <Text style={[styles.groupFilterChipText, tierFilter === filter.value && styles.groupFilterChipTextActive]}>
              {filter.label}
            </Text>
          </Pressable>
        ))}
      </View>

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
          <StatusRow label="Wallet" value={selectedGroupDetail.requirements.walletRequired ? "Required" : "Not required"} />
          <StatusRow label="Identity" value={selectedGroupDetail.requirements.identityVerificationRequired ? "Required" : "Not required"} />
          <StatusRow
            label="Admin fee"
            value={
              selectedGroupDetail.group.adminFeeEnabled
                ? `NGN ${selectedGroupDetail.group.adminFeeAmount.toLocaleString()}`
                : "No Admin Fee"
            }
          />
          <StatusRow
            label="Admin sets"
            value={
              !selectedGroupDetail.group.adminFeeEnabled
                ? "No Admin Fee"
                : "Amount only"
            }
          />
          <StatusRow label="Consent" value={selectedGroupDetail.currentUser.hasConsented ? "Stored" : "Required"} />
          <StatusRow label="Membership" value={selectedGroupDetail.currentUser.isMember ? "Member" : "Not joined"} />
          <StatusRow label="Can join now" value={selectedGroupDetail.currentUser.canJoin ? "Yes" : "No"} />
          <StatusRow label="Cycles" value={`${selectedGroupDetail.cycleSummary.paidCycles}/${selectedGroupDetail.cycleSummary.totalCycles} paid`} />
          <StatusRow label="Collected" value={`NGN ${selectedGroupDetail.cycleSummary.totalCollected.toLocaleString()}`} />
          <StatusRow label="Paid out" value={`NGN ${selectedGroupDetail.cycleSummary.totalPaidOut.toLocaleString()}`} />
          <StatusRow
            label="Cycle next"
            value={
              selectedGroupDetail.cycleSummary.nextAction === "GROUP_COMPLETED"
                ? "Group completed"
                : selectedGroupDetail.cycleSummary.activeCycleNumber
                  ? `Cycle ${selectedGroupDetail.cycleSummary.activeCycleNumber} / ${selectedGroupDetail.cycleSummary.activeCycleState}`
                  : selectedGroupDetail.cycleSummary.nextAction
            }
          />
          {selectedGroupDetail.cycleSummary.lastPayoutCompletedAt ? (
            <StatusRow
              label="Last payout"
              value={new Date(selectedGroupDetail.cycleSummary.lastPayoutCompletedAt).toLocaleDateString()}
            />
          ) : null}
          {pendingRequest ? (
            <StatusRow label="Join request" value={`Pending / ${new Date(pendingRequest.createdAt).toLocaleDateString()}`} />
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
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View>
          <Text style={styles.cardKicker}>Personal Lending</Text>
          <Text style={styles.cardTitle}>{agreements.length} agreement{agreements.length === 1 ? "" : "s"}</Text>
        </View>
      </View>

      {agreements.map((agreement) => {
        const isLender = agreement.lenderId === currentUserId;
        return (
          <View key={agreement.id} style={styles.transactionRow}>
            <View style={styles.transactionDetails}>
              <Text style={styles.transactionTitle}>
                {isLender ? "Lending" : "Borrowing"} NGN {agreement.principalAmount.toLocaleString()}
              </Text>
              <Text style={styles.transactionMeta}>
                Repayable NGN {agreement.totalRepayable.toLocaleString()} &middot; Outstanding NGN{" "}
                {agreement.outstanding.toLocaleString()} &middot; Due {new Date(agreement.dueAt).toLocaleDateString()}
                {agreement.whatsappInviteSentAt ? " · WhatsApp invite sent" : ""}
              </Text>
              <View style={[styles.statusPill, statusPillStyle(agreement.status)]}>
                <Text style={[styles.statusPillText, statusPillTextStyle(agreement.status)]}>{agreement.status}</Text>
              </View>
              {!isLender && agreement.status === "PROPOSED" ? (
                <View style={styles.segmentedControl}>
                  <AuthModeButton active={false} label="Accept" onPress={() => onRespond(agreement.id, "ACCEPTED")} />
                  <AuthModeButton active={false} label="Decline" onPress={() => onRespond(agreement.id, "DECLINED")} />
                </View>
              ) : null}
              {isLender && agreement.status === "PROPOSED" ? (
                <AuthModeButton active={false} label="Cancel" onPress={() => onCancel(agreement.id)} />
              ) : null}
              {!isLender && agreement.status === "ACTIVE" ? (
                <>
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
                    style={[styles.secondaryButton, disabled && styles.buttonDisabled]}
                  >
                    <Text style={styles.secondaryButtonText}>Repay</Text>
                  </Pressable>
                </>
              ) : null}
              {agreement.status === "ACTIVE" && new Date(agreement.dueAt).getTime() <= Date.now() ? (
                <AuthModeButton active={false} label="Evaluate (overdue)" onPress={() => onEvaluate(agreement.id)} />
              ) : null}
            </View>
          </View>
        );
      })}
      {!agreements.length ? <Text style={styles.emptyText}>No loan agreements yet.</Text> : null}

      <View style={styles.groupDetailPanel}>
        <Text style={styles.cardKicker}>Propose a loan agreement</Text>
        <Field keyboardType="email-address" label="Borrower email" onChangeText={setBorrowerEmail} value={borrowerEmail} />
        <Field keyboardType="phone-pad" label="Principal (NGN)" onChangeText={setPrincipalAmount} value={principalAmount} />
        <Field keyboardType="phone-pad" label="Interest (NGN)" onChangeText={setInterestAmount} value={interestAmount} />
        <Field label="Due date (YYYY-MM-DD)" onChangeText={setDueAt} value={dueAt} />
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
            (disabled || !borrowerPhone.trim()) && styles.buttonDisabled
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
          {isSubmitting ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.primaryButtonText}>Propose agreement</Text>}
        </Pressable>
      </View>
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
  const response = await fetch(`${apiBaseUrl}${path}`, {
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
    backgroundColor: "#ffffff"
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
    color: theme.primary,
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
  }
});
