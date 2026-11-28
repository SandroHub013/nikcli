import {
  onMount,
  onCleanup,
  on,
  createSignal,
  createEffect,
  createMemo,
  createResource,
  Show,
  For,
  Suspense,
} from "solid-js"
import { createStore, produce, reconcile, unwrap } from "solid-js/store"
import { getHost, stripAnsi, type SpawnedSession } from "../host/shell"
import {
  EXISTS_MS,
  LIST_MS,
  MINT_MS,
  MINT_SLOW_LEFT_S,
  MINT_SLOW_MS,
  mintTrace,
  waitForAnswer,
} from "../session-new/ask-cli"
import { every, pageHidden, watchDue } from "../host/every"
import {
  mustConfirmLeaving,
  shouldConfirmWindowClose,
  closeConfirmationMessage,
  countWorkingSessions,
  isWorkingAgentPane,
} from "./before-unload"
import { hideButtons, hideChoice, markTrayNoticed, planHide, trayNoticed } from "./tray-hide"
import { trayLabels } from "./tray-labels"
import { RAGU_VERSION_EVERY_MS, parseRaguVersion } from "../host/ragu-version"
import {
  agentMissing,
  isRemoteRoot,
  lastLineOf,
  remoteRoot,
  shellReturned,
  sshArgs,
  sshAsking,
  type RemoteTarget,
} from "../remote/ssh"
import { RemoteSpaceDialog } from "../remote/remote-dialog"
import { discoverProject, grantedRoots, openProject, rootMissing, startFolder, type Project } from "../host/project"
import {
  addRecent,
  cleanOwnRecentsOnce,
  isMissingRecent,
  missingRecents,
  parseRecents,
  removeRecent,
  serializeRecents,
  withMissing,
  withoutMissing,
  type RecentEntry,
} from "../host/recent"
import { pathEquals } from "../host/path"
import { belongsTo, goneFolder, paneProject } from "./pane-project"
import { writeWorkbench } from "./workbench-write"
import { onePickAtATime } from "../record/folder-pick"
import {
  cycleQuality,
  loadRecordDir,
  loadRecordMic,
  loadRecordQuality,
  saveRecordDir,
  saveRecordMic,
  saveRecordQuality,
} from "../record/prefs"
import { syncOpenRouterKey } from "../host/openrouter-key-sync"
import { createSttStreamTransport } from "../host/stt-stream"
import { serializeWorkspace, type WorkspaceState } from "../session/persist"
import { dropIgnoredCopies, ignoreRestore, readSavedWorkspace, restorableCopy, restoreCopy, retryUnreadableCopy } from "../session/unreadable"
import {
  DEFAULT_BINDINGS,
  NOT_FROM_TEXT_FIELDS,
  firesOnPress,
  resolveDefaultBindings,
  runsFromTerminal,
} from "../keyboard/bindings"
import { formatChord, parseChord } from "../keyboard/keymap"
import { CommandPalette } from "../command/palette"
import { paletteStep } from "../command/palette-keys"
import { SessionNew } from "../session-new/session-new"
import { isSavedInstallPane } from "../session-new/install"
import { watchInstall, installExit, typedInstallLine, type InstallWatch } from "../session-new/install-follow"
import { recheckAgents } from "../session-new/availability"
import { connectFailureText, errorMessage, startFailureText } from "../session-new/start-failure"
import { AGENTS, agentById, agentLabel } from "../session-new/agents"
import { oneAtATime } from "./one-at-a-time"
import { RunningSessions } from "./running"
import { restartOf, startArgsFor } from "./start-args"
import { KeyRequestDialog, type KeysHost } from "../secrets/keys-section"
import {
  migrateVoiceKey,
  resolveVoiceKeyConflict,
  saveVoiceKey,
  VOICE_KEY_ENV,
  type LegacyVoiceKey,
  type VoiceKeyHost,
} from "../secrets/voice-key"
import { watchKeychain, XAI_KEY_ENV, xaiKeyChanged, type XaiKeyEffects } from "../secrets/xai-key"
import { KEYS_VERBS, runKeysCommand, type KeyAsker } from "../secrets/keys"
import {
  DEFAULT_MAX_DEPTH,
  checkName,
  depthOf,
  descendants,
  excludeWithAde,
  modelArgs,
  nameTaken,
  opencodeVersion,
  shouldDropOpencodeModel,
  withoutModel,
  resultsDir,
  slugify,
  worktreeArgs,
  worktreePlan,
  effortArgs,
  modelIn,
  withoutEffort,
  dispatchChoice,
  isBaseRef,
  worktreeAddArgs,
} from "../session/orchestra"
import { detectAgents } from "../session-new/availability"
import {
  RESUME,
  lastTakenFor,
  planFork,
  planLastHere,
  planMint,
  startingState,
  mintMark,
  mintMarks,
  MintLedger,
  lastHereBesideMints,
  restoreByAgent,
  restoreFolder,
  claimedByRestore,
  openedConversation,
  LIST_COLS,
  planResume,
  planStart,
  lostConversation,
  resumePromise,
  type ResumePlan,
} from "../session-new/resume"
import {
  countingLines,
  followReports,
  followedFolder,
  lastReportedId,
  newNonce,
  otherFolder,
  parseReport,
} from "../session-new/agent-link"
import { sameFolder } from "../session-new/folder"
import {
  HOOK_TARGETS,
  HOOK_TIMEOUT,
  hookTarget,
  reportsTurns,
  takesActivityExtension,
  reportFamily,
  readHookStatus,
  refreshHookScript,
  type HookHost,
  type HookStatus,
} from "../session-new/agent-hooks"
import { applyNativeGlass, checkNativeGlassStatus, type GlassStatus } from "./glass-window"
import { locale, refreshSystemLocale, syncDocumentLanguage, t, translate, bcp47 } from "../i18n"
import {
  formatMb,
  parseUpdateProgress,
  progressPercent,
  UPDATE_PROGRESS_EVENT,
  type UpdateProgress,
} from "../update/progress"
import { exitedActivity } from "../grid/activity"
import type { McpConfigIO } from "../extensions/mcp-config"
import { willLaunch, type LaunchEntry } from "../session-new/launch"
import type { PresetId } from "../session-new/preset"
import { defaultPaneTitle, titlesOfProject } from "./pane-title"
import { Sidebar } from "../sidebar"
import { formatDroppedPaths } from "../sidebar/file-drag"
import { forgetSpace, restoreSpace } from "../sidebar/forget-space"
import { IconButton, Notice as NoticeBanner } from "../ui/controls"
import { SessionGrid } from "../grid/session-grid"
import { requestRename } from "../grid/rename"
import { focusPane, focusResizeGrip } from "../grid/focus-input"
import { lazyComponent } from "../ui/lazy-component"
import { EmptyProject } from "./empty-project"
import { ProjectBar } from "./project-bar"
import { SidebarToggle, readSidebarHidden, writeSidebarHidden } from "./sidebar-toggle"
import { PillTabs, type PillTabItem } from "../ui/pill-tabs"
import { queueItemLabel, createOpenKeyTracker } from "./bar-queue"
import { RaguPotMark } from "./ragu-pot-mark"
const isTauriDesktop = () => typeof window !== "undefined" && ("__TAURI_INTERNALS__" in window || "__TAURI__" in window)

/**
 * On macOS the window keeps its native traffic lights, drawn over the bar
 * (`TitleBarStyle::Overlay` in lib.rs), so the bar draws no controls of its
 * own and leaves room for the lights on the left.
 */
const isMacOS = () => typeof navigator !== "undefined" && /mac/i.test(navigator.userAgent ?? "")

async function adeWindowMinimize() {
  try {
    const { invoke } = await import("@tauri-apps/api/core")
    await invoke("ade_window_minimize")
  } catch {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window")
      await getCurrentWindow().minimize()
    } catch (e) {
      console.error("Failed to minimize window:", e)
    }
  }
}

async function adeWindowToggleMaximize() {
  try {
    const { invoke } = await import("@tauri-apps/api/core")
    await invoke("ade_window_toggle_maximize")
  } catch {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window")
      await getCurrentWindow().toggleMaximize()
    } catch (e) {
      console.error("Failed to toggle maximize window:", e)
    }
  }
}

async function adeWindowClose() {
  try {
    const { invoke } = await import("@tauri-apps/api/core")
    await invoke("ade_window_close")
  } catch {
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window")
      await getCurrentWindow().close()
    } catch (e) {
      console.error("Failed to close window:", e)
    }
  }
}

function askCloseConfirmation(message: string): Promise<boolean> {
  return askYesNo(message, { ok: t("window.closeConfirm.ok"), cancel: t("window.closeConfirm.cancel") })
}

import { askYesNo, remindQuestion } from "../host/ask"
import { createCloser } from "../editor/closer"
import { pruneProject } from "../session/ade-prune"
import { noRescue, reclaimWorktree, worktreeWork, type Reclaimed, type Retry } from "../session/worktree-close"
import {
  createWorkbench,
  type Pane,
  addPane,
  closePane,
  focusInProject,
  focusedInOpenProject,
  updatePane,
  withPaneNotice,
  isPanelPane,
  expandPane,
  setColumns,
  reorderPanes,
  resizePane,
  deriveWorkspaces,
  toWorkspaceState,
  fromWorkspaceState,
  liveToReopen,
  sessionsToResume,
  nextView,
  ADE_VIEW_LABELS,
  VISIBLE_VIEWS,
  isViewVisible,
  gatewayControllerOn,
  type AdeView,
  type Workbench as WorkbenchState,
} from "./state"
import { AgentConsole } from "../agent/agent-console"
import {
  clearNaturalVoiceFailure,
  naturalVoiceFailureFor,
  transcriptionReady,
  type NaturalVoiceFailure,
} from "../agent/onboarding"
import { Chat } from "../chat/chat"
import { appChatStore } from "../chat/store"
import { barSessionCount } from "./bar-sessions"
import { BotsMain, BotsRoster, botNameFromRoster, openBotByPath } from "../bots/bots"
import { approvalBadge, approvalLine, attentionLine, freshApprovals, freshAttentions, shouldNotifySystem } from "../bots/approval-signal"
import { waitingApprovals, waitingAttentions } from "../bots/approvals-app"
import { forgetSystemNotice, notifySystem, windowInFront } from "../bots/system-notify"
import { createGatewayBarStore } from "../bots/gateway/bar-status"
import { tauriGatewayPanelApi } from "../bots/gateway/bridge"
import { scrubSecrets } from "../bots/terms"
import type { AgentFile } from "../bots/ragu"
import type { Runner } from "../bots/runners"
import { senderToken } from "../session/senders"
import { followInboxRound, inboxEntriesOf, rearmInbox } from "../session/mail-inbox"
import { bodyHash, firstTime, resealUnread, sealedBy, splitSealed, useMailKeys } from "../session/mail-seal"
import { createTakenMail, idsToConfirm, mayConfirmEnded, waitingIn } from "../session/mail-taken"
import { createActivityReads, type ActivityReads } from "../session/activity-reads"
import { boardCandidates, parseOwners, whoOwns } from "../session/owners"
import { mayReroute, pickProvider, setProviderPicker } from "../session/provider-pick"
import { pickByQuota } from "../session/quota-pick"
import { freshSharedQuota } from "../session/quota-store"
import { botLaunch } from "../bots/store"
import { buildCommands, guardedBySheet, keepsPaletteOpen, parseDesignVariantCommand } from "./commands"
import {
  createRecorder,
  eventsPathFor,
  micPathFor,
  TAKE_CLOSE_LIMIT_MS,
  voicePathFor,
  type StartOptions,
} from "../record/recorder"
import { startMicTake } from "../record/mic"
import { exportPromo } from "../record/export"
import { RECORD_VERBS, runRecordRequest, type RecordConsent } from "../record/record-panel"
import { RecordConsentDialog } from "../record/consent-dialog"
import { updateInSteps } from "../update/steps"
import { UpdateDialog } from "../update/update-dialog"
import { BRAND } from "../brand"
import { coverSecrets } from "../record/sensitive"
import {
  DEFAULT_QUALITY,
  EVENTS_MAX_BYTES,
  qualityLabel,
  qualityLevel,
  QUALITY_LEVELS,
  sizePerMinute,
  type RecordQuality,
  type RecordState,
} from "../record/recording"
import { createAdePluginRuntime } from "../plugin/runtime"
import { createManagerPlugin } from "../plugin/built-in/manager"
import { createModsPlugin } from "../plugin/built-in/mods"
import { FILE_PLUGINS_DISABLED, importPluginModule } from "../plugin/loader"
import { parseCommandId } from "../plugin/trust"
import { CONSENT_KEY, consentQuestion, hasConsent, withConsent } from "../plugin/consent"
import { toPluginSession } from "../plugin/session"
import type { DiscoveryIO } from "../plugin/discovery"
import { binaryFromHost } from "../editor/binary-file"
import { markSaved, openBuffer, saveBlockedReason, toLf, withEol } from "../editor/buffer"
import {
  answerLabel,
  detectPermission,
  followPermission,
  permissionIdentity,
  type PermissionAnswer,
} from "../session/permission"
import {
  bottomRows,
  createMenuHold,
  createUnparsed,
  folderTrust,
  menuNames,
  openingTrust,
  statusFromScreen,
} from "../session/screen-question"
import { readReportLine } from "../session/report"
import { asOneLine, asSubmittedLine, clippedForNote, confirmDeadline, pasteSettled, submitCheck } from "../session/typing"
import { searchPaths, walkProject } from "../search"
import { createProjectWalk } from "./project-walk"
import {
  spawnDepthRefusal,
  spawnLimit,
  spawnLimitRefusal,
  USAGE,
  USAGE_DECISIONI,
  USAGE_DESIGN,
  agentsTable,
  briefOf,
  byProject,
  formatCancel,
  formatNudge,
  updatesAnsweredBy,
  formatElapsed,
  formatTimeNote,
  timeNoteFor,
  lineIsTaken,
  formatUpdate,
  keptBody,
  activityOrFormer,
  keptActivity,
  parseOpenRequests,
  shouldRering,
  type Activity,
  requestState,
  relaunchRefusal,
  requestsTable,
  shouldNudge,
  type OpenRequest,
  formatDelivery,
  holdsForAnswer,
  quietOutcome,
  hookClosesScreenPrompt,
  interruptEnds,
  afterInterrupt,
  isFree,
  QUIET_FREE_MS,
  isQuestionOpen,
  activityOccupiesPane,
  statusFromActivity,
  sameDir,
  formatLateReply,
  formatLost,
  reportMailboxInstallError,
  noticeTarget,
  registerAuthor,
  earlyCloseReason,
  formatRequest,
  parseMessage,
  resolveAgent,
  resolveTarget,
  sessionsTable,
  UNSEALED_MAIL,
  claimedSender,
  verifySender,
  unverifiedSenderRefusal,
  voiceConfirmationFor,
  type MailPane,
  type Message,
  formatBell,
  formatHeld,
  formatHeldByMenu,
  formatHeldSilentReceipt,
  formatEnterLost,
  waitsForLine,
  formatEnterStuck,
  formatExitedUnsent,
  formatOpeningDropped,
  formatHeldByScreen,
  formatSilentStart,
  formatHeldDialogReceipt,
  formatHeldMenuReceipt,
  formatHeldReceipt,
  HELD_BY_LINE,
  HELD_BY_SCREEN,
  formatUnread,
  formatWedged,
  interruptAnswer,
  interruptPlan,
  performInterrupt,
  shellRefusal,
  typesMailInto,
  WEDGE_MS,
  openDecisions,
  type OpenDecision,
  goesToInbox,
  inboxName,
  parseInbox,
  failedReceipt,
  hungReceipt,
  lateLockReceipt,
  type InboxEntry,
} from "../session/mailbox"
import { mailboxInstallReason } from "../session/mailbox-install"
import {
  createOutputClaims,
  outputRun,
  outputSaysWorking,
  stampingInput,
  type OutputRun,
} from "../session/output-activity"
import { createLineQueue } from "../session/line-queue"
import type { Snapshot } from "../raguverse/protocol"
import { createSlotBook, shopId, worldSnapshot } from "../raguverse/snapshot"
import { forwardedCommand } from "../raguverse/chords"
import { raguverseOpening } from "../raguverse/open"

import { quotaForAgent } from "../session/quota"
import { useSharedQuota } from "../session/quota-store"
import {
  BOX_READ_MS,
  deliveryResult,
  enterAgain,
  lineGiven,
  lineStays,
  ringAgain,
  textInBox,
  typeThenEnter,
  type DeliveryResult,
  type LineOutcome,
} from "../session/enter"
import { watchLongTasks } from "../session/long-task-log"
import { formatSpawnFailed, spawnOutcome } from "../session/spawn-outcome"
import { isTyping, questionOpened, submittedSince, typedAfter, typedSince } from "../session/typed-line"
import { createPasteModes } from "../session/paste-mode"
import { createChangeWriter } from "../session/change-writer"
import {
  composerLine,
  composerOf,
  composerRow,
  barModelOrFooter,
  cursorSaysDialog,
  dialogOver,
  enterBlocked,
  followKeys,
  forgetRefocus,
  lineBegunNow,
  mayTypeNow,
  questionHolds,
  readsComposer,
  refocusedNow,
  type ComposerState,
} from "../session/composer"
import { COMPOSER_LOG_KEY, composerLogEntry, disagreement, logWith, type ComposerLogReason } from "../session/composer-log"
import { blindNow, createDeliverNow, turnKnown, type BlindHold, type DeliverNowChange } from "../session/deliver-now"
import { parseQueue, queueToSave, waitsForRestore, waitsForStart } from "../session/mail-queue"
import { expiredNotices, gatherNotices, joinNotices } from "../session/held-notices"
import {
  clientStoppedReading,
  createMailLanes,
  createMailRound,
  pulseRuns,
  dropFrom,
  hangNotice,
  lockCameTooLate,
  mailDeadline,
  mailLane,
  oneSettleAtATime,
} from "../session/mail-lanes"
import {
  canSuspend,
  closeSuspendedTree,
  stopForSuspend,
  offersSuspend,
  parseSuspendedMail,
  suspendedDelivery,
  suspendedMailToSave,
  keptWithoutProcess,
  SUSPEND_REASON,
  type SuspendCheck,
  type SuspendContext,
} from "../session/suspend"
import {
  formatFallbackLine,
  formatHandoff,
  handoffOutcome,
  lateNo,
  parseHandoffs,
  parseNativeSessions,
  createModeTracker,
  routeFor,
  type Handoff,
  type NativeSession,
  type PermissionClass,
} from "../session/native-mail"

/** Who a message is from and what it is, for the inbox when it is too long to type. */
type InboxMeta = { id: string; kind: InboxEntry["kind"]; from: string }
import {
  applyKvAcross,
  memoryAddReply,
  memoryEntry,
  parseKvStore,
  statsTable,
  withMemoryEntry,
  type TokenUsage,
} from "../session/shared"
import { displayArgs, withIntro } from "../session-new/intro"
import { createThemeState } from "./theme-state"
import { createPaneRecords } from "./pane-records"
import { createAutosave } from "./autosave"
import { closeAfterSaving } from "./close-window"
import { createInFlight } from "../session/in-flight"
import { bindMenu } from "../ui/menu"
import { createPaneRenderer } from "./pane-renderer"
import { Splash } from "../splash/splash"
import { splashRemainingMs } from "../splash/timing"
import { createPanelRouter, createPendingPanelReplies, dictationHold, panelReplyHold } from "../panels/router"
import { acceptsRequests, panelsHelp } from "../panels/protocol"
import { alternateRows, createScreenRequests } from "../panels/screen-requests"
import { BROWSER_VERBS, runBrowserCommand, type BrowserController } from "../browser/binding"
import {
  formatRequestDetails,
  formatRequestLine,
  requestStem,
  type BrowserRequest,
  type Rect,
} from "../browser/request"
import { devServerUrl, offerKey, shouldOffer, type DevServerOffer } from "../browser/dev-server"
import { DevServerOffers } from "../browser/dev-server-offer"
import { VIDEO_VERBS } from "../video/video"
import { MODEL_VERBS } from "../model3d/model"
import { SIMULATOR_VERBS } from "../simulator/simulator"
import { PLAYABLE_EXTENSIONS } from "../video/video"
import { playWav } from "../voice/wav-player"
import { testBuildMarked } from "../host/build-identity"
import { pageFirstRun, voiceStorageFor } from "../host/first-run"
import { MODEL_EXTENSIONS } from "../model3d/model"
import {
  createOutsideConfirmationTracker,
  markdownLinkRefusal,
  openPathLink,
  paneShowing,
  readsText,
  routeForFile,
  viewKind,
} from "./open-route"
import { guessDevServers } from "../simulator/simulator"
import { DecisionsSheet } from "../decisions/decisions-sheet"
import { distinctNames } from "../choices/list"
import { createToast } from "./toast"
import { createSettled } from "./settled"
import {
  deliveryLine,
  deliveryState,
  answerItem,
  enqueue,
  markDelivered,
  OUTBOX_KEY,
  parseOutbox,
  pendingFor,
  chooseRecipient,
  parseRecipients,
  RECIPIENT_KEY,
  resolveRecipient,
  type RecipientChoice,
  pruneOutbox,
  reopenLine,
  resolveDeliveryTarget,
  type OutboxItem,
} from "../decisions/delivery"
import { createDecisionsHub } from "../decisions/hub"
import { createDecisionsRegister } from "../decisions/register"
import { answerLedger } from "../session/answer-ledger"
import { askerLedger } from "../session/asker-ledger"
import { decisionsPath } from "../decisions/store"
import { formatMoment as formatDesignMoment } from "../design/answer"
import { Sheet } from "../ui/sheet"
import {
  OUTBOX_KEY as DESIGN_OUTBOX_KEY,
  RECIPIENT_KEY as DESIGN_RECIPIENT_KEY,
  chooseRecipient as chooseDesignRecipient,
  deliveryLine as designDeliveryLine,
  deliveryState as designDeliveryState,
  answerItem as designAnswerItem,
  enqueue as enqueueDesign,
  markDelivered as markDesignDelivered,
  parseOutbox as parseDesignOutbox,
  parseRecipients as parseDesignRecipients,
  pendingFor as pendingForDesign,
  pruneOutbox as pruneDesignOutbox,
  reopenLine as designReopenLine,
  resolveDeliveryTarget as resolveDesignDeliveryTarget,
  resolveRecipient as resolveDesignRecipient,
} from "../design/delivery"
import { createDesignHub } from "../design/hub"
import { createDesignRegister } from "../design/register"
import { watchRegisters } from "../host/register-watch"
import { designPath } from "../design/store"
import { foldProposals, type DesignProposal } from "../design/state"
import { parseDesignLog } from "../design/log"
import { mayDeliver } from "../decisions/answer"
import { answered as answeredProposal, answeredInAde, choiceLine, proposalEvent } from "../design/propose"
import {
  WAITERS_KEY as DESIGN_WAITERS_KEY,
  addWaiter as addDesignWaiter,
  dropWaiters as dropDesignWaiters,
  dueWaiters as dueDesignWaiters,
  givenUp as designGivenUp,
  holdsDelivery as holdsDesignDelivery,
  markWritten as markDesignWaitersWritten,
  parseWaiters as parseDesignWaiters,
  pruneWaiters as pruneDesignWaiters,
  waiterFor as designWaiterFor,
  waitingFor as designWaitingFor,
  type DesignWaiter,
} from "../design/waiters"
import { mediaUrl } from "../video/video"
import { createSheetWatch, sheetLabel, sheetPaneFor, sheetTitle, sheetUrl, type PaneSheet } from "../design/sheet"
import { formatNotesFile, formatNotesLine, notesFilePath, notesFileRelative } from "../design/notes"
import { registerWrite, withPlace } from "../session/register-write"
import {
  AgentOrb,
  createPlaybackMeter,
  createWebSpeechSpeaker,
  createFakeSpeaker,
  activeReplyVoice,
  speakingReplyVoice,
  isKokoroVoice,
  interfaceLocale,
  replyLocale,
  g2pLocale,
  isOpenRouterKeyRemoved,
  markOpenRouterKeyRemoved,
  clearOpenRouterKeyRemoved,
  readLegacyOpenRouterKey,
  clearLegacyOpenRouterKey,
  dropLegacyParakeet,
  loadVoiceSettings,
  saveVoiceSettings,
  summarizeVoiceShortcutConflicts,
  VoiceHud,
  VoiceOrb,
  ListeningIndicator,
  wakeWordEnabled,
  shortcutActivationEnabled,
  describeShortcut,
  holdsToTalk,
  kokoroVoice,
  KOKORO_DOWNLOAD_BYTES,
  isMaiVoice,
  localReplyVoice,
  maiReplyVoice,
} from "@ragu/voice/light"
// Types only: the engine itself comes in with `import()` when the voice is first used (`buildVoiceRuntime`).
import type {
  InstallProgress,
  MaiFailureKind,
  PackState,
  ReplyVoice,
  StreamState,
  VoiceMode,
  VoiceSettings,
} from "@ragu/voice"
import { createLazyVoiceEngine } from "../voice/lazy-engine"
import { createPackController, followInstall, installCancelled } from "./voice-pack-controller"
import { ShotTray, createShotSource } from "../shots"
import {
  copyToClipboard,
  disposeTerminal,
  getTerminal,
  hasTerminal,
  ptySize,
  refreshTerminalThemes,
  startOnCleanScreen,
  writeToTerminal,
} from "../terminal/registry"
import { createDiscardNotes } from "../terminal/discard-notes"
import type { LinkRequest } from "../terminal/links"
import {
  OPENING_TIMEOUT_MS,
  REMOTE_STEP_NOTE_MS,
  bytesAfter,
  clockAfterMenu,
  decideOpening,
  OPENING_SETTLE_MS,
  drawsText,
  enterIsUsersLine,
  openingDropReason,
  openingStep,
  screenDrawn,
  type OpeningBytes,
} from "../session/opening"
import { cleanTranscriptLine } from "../session/transcript-line"
import { createLineWriter, withLines } from "./pane-lines"
import { createRawWindows } from "../session/raw-window"
import { NEW_PANE_ITEMS, showsAllForNewPane, showsNewPane, type NewPaneItem } from "./new-pane"
import {
  addNotice,
  bellTone,
  dismissClosedApprovals,
  dismissClosedAttentions,
  dismissNotice,
  markAllRead,
  unreadCount,
  type Notice,
  type NoticeKind,
} from "./notifications"
import { checkMessage, createUpdateWatch, type UpdateMemory, type UpdateWatch } from "../update/watch"
import { isReleasePage, type AvailableUpdate } from "../update/release"
import { createAdeVoiceHost } from "../voice/host"
import { createPushToTalkHandler, resolveVoiceOrAdeKey } from "../voice/shortcuts"
import {
  GLOBAL_VOICE_EVENT,
  globalVoiceAction,
  isVoiceSetUp,
  refusalsOf,
  registerVoiceShortcuts,
  serialiseRegistrations,
  shortcutsNote,
  unknownChordMessage,
} from "../voice/global-shortcut"
import { createXaiKeyWatch } from "../voice/xai-key-watch"
import { createListenGuard, pollListenGuard } from "../voice/listen-guard"
import { createProactiveAlerts } from "../voice/proactive-alerts"

/*
 * The settings panel is loaded when it is first opened. It holds every settings page and, with the voice's, the voice package's
 * components and Effect runtime: none of it is needed to draw the first screen.
 */
const SettingsSheet = lazyComponent(() => import("../settings/settings-sheet").then((module) => ({ default: module.SettingsSheet })))
/* The design register's sheet is loaded when it is first opened: the register itself (the hub) is not, it listens from the start. */
const DesignSheet = lazyComponent(() => import("../design/design-sheet").then((module) => ({ default: module.DesignSheet })))

const DEFAULT_PREVIEW_URL = "http://localhost:3000"

/** Every command `runCommand` below actually implements. */
const HANDLED_COMMANDS = new Set([
  "palette.open",
  "session.new",
  "project.open",
  "pane.close",
  "pane.expand",
  "pane.rename",
  "pane.deliverNow",
  "pane.resize",
  "view.toggle",
  "theme.toggle",
  "sidebar.toggle",
  "browser.new",
  "process.kill",
  "voice.toggle",
  "voice.settings",
  "shortcuts.open",
  "panes.closeGone",
  "recents.forgetGone",
])

function isHandledCommand(id: string): boolean {
  return HANDLED_COMMANDS.has(id) || id.startsWith("project.recent.") || parseDesignVariantCommand(id) !== undefined
}

/**
 * Makes every pane id different from every other, whatever the clock says.
 *
 * Ids were `n${Date.now()}-${index}`, unique within one launch because the
 * form numbers its slots, and not unique across launches: two sessions started
 * in the same millisecond with the same slot number — four spoken sessions, or
 * one started just after a close freed an index — produced the same string
 * twice. Nothing checks for it. `addPane` appends, `closePane` would then drop
 * both, `updatePane` would write to both, and the terminal registry would hand
 * them a single xterm. A counter makes the case impossible.
 */
let paneSequence = 0

/** A new pane id for panes that are not sessions: browser, video, design, diff, file (review area 2). */
const newPaneId = (prefix: string) => `${prefix}${Date.now()}-${++paneSequence}`

/**
 * How much of a session's output a pane keeps in memory.
 *
 * The scrollback the user can actually reach; what goes to disk is bounded
 * separately by `transcript-budget`.
 */
const MAX_PANE_LINES = 200

export function Workbench() {
  const platform = navigator.userAgent.includes("Mac") ? "mac" : "other"
  const bindings = resolveDefaultBindings(platform)

  // The sidebar, shown or hidden from the top bar, the palette or Ctrl+Shift+B (`sidebar-toggle.tsx`).
  const sidebarStorage = (() => {
    try {
      return window.localStorage
    } catch {
      return undefined
    }
  })()
  const [sidebarHidden, setSidebarHidden] = createSignal(readSidebarHidden(sidebarStorage))
  const toggleSidebar = () => {
    const hidden = !sidebarHidden()
    setSidebarHidden(hidden)
    writeSidebarHidden(sidebarStorage, hidden)
  }

  /*
   * The workbench is a store, and `wb()` hands back the store itself.
   *
   * It was one signal holding every pane and every transcript, so a single
   * line of output from one agent replaced the whole object and woke every
   * consumer of `wb()` — the sidebar's project list, the tab strip's session
   * count, the autosave, the grid — several times a second, with four agents
   * running. A store notifies per property: pushing a line onto one pane's
   * transcript reaches the component drawing that transcript and nobody else.
   *
   * The accessor shape stays `wb()` so the reads below are unchanged, and it
   * still works: what tracks is the property read on the proxy it returns,
   * not the call. The one thing that no longer tracks is reading `wb()` and
   * nothing else, which the autosave used to do — see `revision`.
   */
  const [wbStore, setWbStore] = createStore<WorkbenchState>(createWorkbench())
  const wb = () => wbStore

  /**
   * Bumped by every write to the workbench.
   *
   * The autosave has to run on any change at all, and with a store there is no
   * single thing to read that means "anything moved". `equals: false` makes
   * every bump a notification even when the number repeats.
   */
  const [revision, setRevision] = createSignal(0, { equals: false })

  /** Applies a whole new workbench, keeping the parts that did not change: see `workbench-write.ts`. */
  const setWb = (next: WorkbenchState | ((current: WorkbenchState) => WorkbenchState)) => {
    writeWorkbench(wbStore, setWbStore, next)
    setRevision((n) => n + 1)
  }
  /*
   * Which panes have a terminal worth drawing.
   *
   * Not derived from `running`: a session that has exited still has scrollback
   * the user is reading, and a pane restored from a previous run has none at
   * all. Membership starts at the first byte and ends when the pane closes.
   */
  const [liveTerminals, setLiveTerminals] = createSignal<Set<string>>(new Set())
  /*
   * Started before the host is known to exist, because the check is the same
   * one the host module already makes and asking twice would only mean the
   * tray misses the screenshots taken while it waited for an answer.
   */
  const shotSource = createShotSource(
    typeof window !== "undefined" && "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>),
  )
  const [project, setProject] = createSignal<Project>()
  // The Chat's conversations are sessions of the project too (bar-sessions.ts).
  const chatStore = appChatStore()
  /** Who a new pane belongs to: the open project, by name and by folder (see `pane-project.ts`). */
  const here = () => {
    const open = project()
    return { workspaceId: open?.name ?? "workspace", ...(open?.root ? { projectRoot: open.root } : {}) }
  }
  /** The installed ragu, read from the binary; undefined until asked, and
      after an answer that says nothing. */
  const [raguVersion, setRaguVersion] = createSignal<string>()
  const [recents, setRecents] = createSignal<RecentEntry[]>([])
  /* The recent projects whose folder is gone, marked in the sidebar and the palette; never removed on their own. */
  const [missingRoots, setMissingRoots] = createSignal<ReadonlySet<string>>(new Set())

  /**
   * What the startup screen is saying, or nothing once it is done.
   *
   * A string rather than a flag: the splash is up for as long as ADE is
   * genuinely still finding things, and telling the user *which* thing is
   * the difference between a wait and a hang.
   */
  const [booting, setBooting] = createSignal<string | undefined>(t("boot.host"))
  let skipSplashResolver: (() => void) | undefined
  const dismissSplash = () => {
    if (skipSplashResolver) {
      skipSplashResolver()
      skipSplashResolver = undefined
    }
    setBooting(undefined)
  }

  /**
   * The sidebar's project list, rebuilt only when it would differ.
   *
   * A memo rather than a call in the JSX: it reads a handful of fields per
   * pane — id, title, status, workspaceId, activity — and with those tracked
   * one at a time, a pane printing output does not rebuild the list, and the
   * sidebar is not handed a new array to diff for every line.
   */
  const workspaces = createMemo(() => {
    const currentProject = project()
    const gone = missingRoots()
    const list: Array<{ root: string; name: string; branch?: string; missing?: boolean }> = recents().map((r) => ({
      root: r.root,
      name: r.name,
      missing: isMissingRecent(gone, r.root),
      branch: r.root === currentProject?.root || r.name === currentProject?.name ? currentProject?.branch : undefined,
    }))
    if (currentProject && !list.some((p) => p.name === currentProject.name || p.root === currentProject.root)) {
      list.unshift({
        root: currentProject.root,
        name: currentProject.name,
        branch: currentProject.branch,
      })
    }
    return deriveWorkspaces(wb().panes, list)
  })
  const [paletteOpen, setPaletteOpen] = createSignal(false)
  const [hasHost, setHasHost] = createSignal(false)
  const [selectedFile, setSelectedFile] = createSignal<string | undefined>()
  // The launch screen is a state, not an empty grid: it has to be reachable with
  // six sessions already running, which is exactly when a seventh is wanted.
  const [starting, setStarting] = createSignal(false)
  /* The agent «Nuova sessione» opens on, set when an install the user started has just finished. */
  const [launcherAgent, setLauncherAgent] = createSignal<string>()
  const [remoteOpen, setRemoteOpen] = createSignal(false)
  const themeState = createThemeState()
  const theme = themeState.theme
  const [glassStatus, setGlassStatus] = createSignal<GlassStatus>()
  onMount(() => void checkNativeGlassStatus().then(setGlassStatus))

  /*
   * xterm is handed concrete colours, so it cannot follow the theme on its own.
   *
   * The attribute below drives the whole stylesheet, but a terminal resolved
   * its palette once and keeps it: the repaint has to be pushed. Deferred by a
   * frame because this effect runs before the new `data-theme` has been
   * committed to the DOM, and the probe reads the cascade as it stands.
   */
  createEffect(() => {
    const currentTheme = theme()
    const isGlass = currentTheme === "glass"
    void applyNativeGlass(isGlass).then((err) => {
      if (err && isGlass) {
        setGlassStatus({ supported: false, effect: "none", reason: err })
      }
    })

    const opacity = themeState.glassOpacity() / 100
    if (typeof document !== "undefined") {
      if (isGlass) {
        document.documentElement.setAttribute("data-theme", "glass")
        document.documentElement.style.setProperty("--ade-glass-opacity", String(opacity))
      } else {
        document.documentElement.removeAttribute("data-theme")
        document.documentElement.style.removeProperty("--ade-glass-opacity")
      }
      const shell = document.querySelector<HTMLElement>('[data-component="ade-shell"]')
      if (shell) {
        shell.style.setProperty("--ade-glass-opacity", String(opacity))
      }
    }

    const frame = requestAnimationFrame(() => refreshTerminalThemes())
    onCleanup(() => {
      cancelAnimationFrame(frame)
      if (typeof document !== "undefined") {
        document.documentElement.removeAttribute("data-theme")
        document.documentElement.style.removeProperty("--ade-glass-opacity")
      }
    })
  })

  /*
   * Everything keyed by pane id, in one place so it is forgotten in one place.
   * See `pane-records.ts` for why that matters.
   */
  const records = createPaneRecords()
  const { reports, buffers, bufferLoading, bufferError, bufferBinary, permissions } = records

  /*
   * One line for things the user has to be told but must not be stopped for.
   *
   * It used to be the worktree board's status line, which is where the file
   * editor borrowed it from. With the board gone those messages had nowhere
   * left to appear, and a save that failed would have failed in silence — so
   * the notice is now the shell's own, rendered above the section.
   */
  const [notice, setNotice] = createSignal<string>()
  // What the strip is showing: an error is announced as an alert, the rest are read in turn.
  const [noticeKind, setNoticeKind] = createSignal<NoticeKind>("error")
  const noticeRole = (): "alert" | "status" => (noticeKind() === "error" ? "alert" : "status")
  // Where the last answer of a sheet went, once the sheet is gone (`surface/toast.ts`).
  const toast = createToast()

  /*
   * The same messages, kept.
   *
   * The strip above is transient by design — it is for the thing that just
   * happened — and everything it showed was lost the moment the next one
   * arrived or the user dismissed it. The bell is where they accumulate, so
   * a save that failed while the user was reading another session is still
   * findable afterwards.
   */
  const [notices, setNotices] = createSignal<Notice[]>([])
  const [noticesOpen, setNoticesOpen] = createSignal(false)
  // The copy of the saved sessions whose «Ripristina» is waiting for the user's yes.
  const [restoreAsking, setRestoreAsking] = createSignal<string>()
  const [newPaneOpen, setNewPaneOpen] = createSignal(false)
  // The buttons the two menus give the focus back to on Esc (`bindMenu`).
  let newPaneButton: HTMLButtonElement | undefined
  let noticesButton: HTMLButtonElement | undefined

  /** Says it once, in both places: the strip now, the bell afterwards. */
  const report = (text: string, kind: NoticeKind = "error", paneId?: string) => {
    setNotice(text)
    setNoticeKind(kind)
    setNotices((list) => addNotice(list, { kind, text, at: Date.now(), ...(paneId ? { paneId } : {}) }))
  }
  /** The kept copy of the saved sessions put back as the workspace, and the page reloaded to read it. After the user's yes only. */
  const restoreSessions = (copyKey: string) => {
    setRestoreAsking(undefined)
    // The browser's «leave this page?» no longer appears on this path (it would come after the data changed), so what it
    // protected is checked here: a file with unsaved changes would be lost with the reload.
    if (Object.values(buffers()).some((buffer) => buffer.dirty)) {
      report(t("workspace.restore.saveFirst"))
      return
    }
    // Nothing may write the current workbench over it, on the way out either (`pagehide`).
    workspaceRestoring = true
    persistMail()
    if (!restoreCopy(localStorage, copyKey)) {
      workspaceRestoring = false
      report(t("workspace.restore.failed"))
      return
    }
    window.location.reload()
  }
  /*
   * A bot waits for the user (the user's choice 4): a line in the bell for each new request, gone when the request is
   * answered or runs out, and a system notification when ADE is behind. The rules are in `bots/approval-signal.ts`.
   */
  let approvalsSeen: ReadonlySet<string> = new Set()
  createEffect(() => {
    const waiting = waitingApprovals()
    const { fresh, seen } = freshApprovals(approvalsSeen, waiting)
    approvalsSeen = seen
    setNotices((list) => dismissClosedApprovals(list, seen))
    for (const one of fresh) {
      setNotices((list) =>
        addNotice(list, {
          kind: "warning",
          text: approvalLine(one),
          bot: one.bot,
          ...(one.room ? { room: one.room } : {}),
          approval: one.id,
          at: Date.now(),
        }),
      )
      // ADE is behind: a system notification saying whose bot and what it wants, and the taskbar flash (`bots/system-notify.ts`).
      if (shouldNotifySystem(windowInFront())) void notifySystem({ id: one.id, title: "ADE", body: approvalLine(one) })
    }
    forgetSystemNotice(seen)
  })
  /*
   * A bot's gateway link requires attention (fatal error or 10 min without connecting): an error line in the bell,
   * gone when the link reconnects, and taskbar flash when ADE is behind.
   */
  let attentionsSeen: ReadonlySet<string> = new Set()
  createEffect(() => {
    const waiting = waitingAttentions()
    const { fresh, seen } = freshAttentions(attentionsSeen, waiting)
    attentionsSeen = seen
    setNotices((list) => dismissClosedAttentions(list, seen))
    for (const one of fresh) {
      setNotices((list) =>
        addNotice(list, {
          kind: "error",
          text: attentionLine(one),
          bot: one.bot,
          platform: one.platform,
          tab: "platforms",
          gatewayAttention: one.id,
          at: Date.now(),
        }),
      )
      if (shouldNotifySystem(windowInFront())) void notifySystem({ id: one.id, title: "ADE", body: attentionLine(one) })
    }
    forgetSystemNotice(seen)
  })
  /** The bell's «Apri»: the Bot section, on that bot, or on the room where it was asked. */
  const openWaitingBot = (path: string, room?: string, tab?: "talk" | "platforms" | "routines" | "memory" | "permissions") => {
    setWb((w) => ({ ...w, view: "bot" }))
    openBotByPath(path, room, tab)
    setNoticesOpen(false)
  }
  /*
   * Gateway indicator in the bottom bar (Point 4): only shown if a messaging app is enabled.
   */
  const gatewayBar = gatewayControllerOn(isTauriDesktop())
    ? createGatewayBarStore(tauriGatewayPanelApi())
    : undefined
  onCleanup(() => gatewayBar?.dispose())
  /* A button on the strip, for the one notice it was made for: shown only while that text is. */
  const [noticeAction, setNoticeAction] = createSignal<{ text: string; label: string; run: () => void }>()

  /*
   * What the agents actually wrote, for the detectors that search it.
   * See `session/raw-window.ts`: the transcript is the cleaned copy and is
   * the wrong thing to run a regex over.
   */
  const rawWindows = createRawWindows()

  /*
   * Where an agent's `@ade …` line ends up. See `panels/router.ts`.
   *
   * The registry is here and not inside a pane because the agent asking is
   * not in the pane being asked: a session types the request on its own
   * stdout, and the panel that answers is a different tile in the grid.
   */
  const panels = createPanelRouter()

  /**
   * Notes in one session's transcript which panels it can drive.
   *
   * Never typed into the pty. Each line typed there is a prompt submitted to
   * the agent: opening one 3D panel queued six in Claude Code, and agy
   * redrew the usage lines where `onLine` read them back as requests, which
   * answered with an error, which agy redrew, with no end (0.5.0 trial).
   */
  const announcePanels = (paneId: string, panel: string) => {
    if (!running.has(paneId)) return
    for (const line of panels.greeting(panel)) appendLine(paneId, line, "note", "ade")
  }

  /*
   * API keys (S23): the host keeps the values in the system keychain; here
   * only names travel. An agent can list what exists and ask the user for a
   * key with `@ade keys ask ENV motivo`, which opens a dialog and nothing more.
   */
  const [keysAvailable, setKeysAvailable] = createSignal(false)
  void getHost().then((host) => setKeysAvailable(Boolean(host?.listSecrets)))
  const withKeys = async () => {
    const host = await getHost()
    if (!host?.listSecrets || !host.saveSecret || !host.deleteSecret || !host.copySecret) {
      throw new Error(t("keys.error.noKeyring"))
    }
    return host as Required<Pick<typeof host, "listSecrets" | "saveSecret" | "deleteSecret" | "copySecret">>
  }
  /*
   * The page's saves and deletions also reach the voice when they touch its
   * key (`OPENROUTER_API_KEY`): removed here, the voice stops spending it at
   * the next sentence and ragu's copy does not bring it back; saved here,
   * the voice uses it from the next sentence. The xAI key (`XAI_API_KEY`) is
   * read by Rust at each socket, so the page only lifts a refusal when a new
   * one is saved, and closes the open socket when it is removed.
   */
  const keysService: KeysHost = {
    list: () => withKeys().then((host) => host.listSecrets()),
    save: async (draft) => {
      await withKeys().then((host) => host.saveSecret(draft))
      if (draft.env === VOICE_KEY_ENV) {
        clearOpenRouterKeyRemoved()
        void refreshVoiceKey()
      }
      if (draft.env === XAI_KEY_ENV) xaiKeyChanged("saved", xaiKeyEffects)
      // The variable of the xAI entry may have been changed away from `XAI_API_KEY`: the key is no longer there, and the keychain says so.
      else void refreshXaiKey()
    },
    remove: async (name) => {
      const host = await withKeys()
      const env = (await host.listSecrets()).find((key) => key.name === name)?.env
      await host.deleteSecret(name)
      if (env === VOICE_KEY_ENV) {
        markOpenRouterKeyRemoved()
        void refreshVoiceKey()
      }
      if (env === XAI_KEY_ENV) xaiKeyChanged("removed", xaiKeyEffects)
    },
    copy: (name) => withKeys().then((host) => host.copySecret(name)),
  }
  const keysHost = (): KeysHost | undefined => (keysAvailable() ? keysService : undefined)

  /** The session that wrote a request, by name: the questions say who asks. */
  const askerOf = (from: string | undefined): string | undefined => {
    const pane = from ? wb().panes.find((candidate) => candidate.id === from) : undefined
    return pane?.title || undefined
  }

  /*
   * A panel opening a page that is not this machine's, on the user's yes:
   * once per request, never remembered (review of review-alti, 1.3). A file
   * an agent shows can carry «@ade browser open …» as well as the agent can.
   */
  const confirmOpen = (panel: "browser" | "app", url: string, from: string | undefined) =>
    askYesNo(
      t(
        panel === "browser" ? "panels.consent.browser" : "panels.consent.app",
        askerOf(from) ?? t("panels.consent.someone"),
        url,
      ),
      {
        ok: t("panels.consent.allow"),
        cancel: t("panels.consent.deny"),
      },
    )
  const [keyRequest, setKeyRequest] = createSignal<{ env: string; reason: string; asker?: KeyAsker }>()
  panels.register("keys", {
    verbs: KEYS_VERBS,
    run: (request, from) => {
      // Who asks, for the dialog: the pane's name and its agent.
      const pane = from ? wb().panes.find((candidate) => candidate.id === from) : undefined
      const agentId = pane?.agent ?? pane?.model
      const asker = pane && agentId ? { title: pane.title, agentId } : undefined
      const ask = (env: string, reason: string) => setKeyRequest({ env, reason, ...(asker ? { asker } : {}) })
      return runKeysCommand({ list: keysService.list, ask }, request).catch((failure: unknown) => ({
        ok: false as const,
        reason: failure instanceof Error ? failure.message : String(failure),
      }))
    },
  })

  /*
   * `@ade browser …` (S46): a session opens a web pane bound to itself and
   * drives it. One handler for every pane, since the answer depends on who
   * asks; each mounted pane leaves its controls in `browserControllers`.
   */
  const browserControllers = new Map<string, BrowserController>()
  /** The web pane bound to session `ownerId`, the most recent if several. */
  const ownedBrowser = (ownerId: string) =>
    wb()
      .panes.filter((p) => p.browserUrl && p.browserOwner?.id === ownerId)
      .at(-1)
  /** A new web pane on `url`, bound to `owner`, in the owner's project. */
  /** `sheet`: a design sheet's pane is born with it, or its first load refuses the `ade-media` address. */
  const openOwnedBrowser = (
    url: string,
    owner: { id: string; title: string },
    focus: boolean,
    sheet?: PaneSheet,
  ): Pane => {
    const pane: Pane = {
      id: newPaneId("b"),
      title: sheet ? sheetLabel(sheet) : t("newPane.browser"),
      ...(sheet ? { designSheet: sheet } : {}),
      status: "working",
      model: "—",
      mode: "browser",
      browserUrl: url,
      browserOwner: owner,
      // The owning session's project, name and folder both; the open one without an owner pane.
      ...(() => {
        const ownerPane = wb().panes.find((p) => p.id === owner.id)
        if (!ownerPane) return here()
        return {
          workspaceId: ownerPane.workspaceId,
          ...(ownerPane.projectRoot ? { projectRoot: ownerPane.projectRoot } : {}),
        }
      })(),
      lines: [],
    }
    setWb((w) => (focus ? addPane(w, pane) : { ...addPane(w, pane), focusedId: w.focusedId }))
    return pane
  }
  /*
   * The design sheets' reload: one more register in the pass that lists `.ade/`
   * already (`watchRegisters` below). The pane's own Reload does it, so the
   * address and the history stay as they are.
   */
  const sheetWatch = createSheetWatch({
    sheets: () =>
      wb().panes.flatMap((pane) => (pane.designSheet ? [{ id: pane.id, file: pane.designSheet.file }] : [])),
    reload: (id) => browserControllers.get(id)?.reload(),
  })
  panels.register("browser", {
    verbs: BROWSER_VERBS,
    run: (request, from) =>
      runBrowserCommand(
        {
          session: (id) => {
            const pane = wb().panes.find((p) => p.id === id && !isPanelPane(p))
            return pane && isRunning(pane.id) ? { id: pane.id, title: pane.title } : undefined
          },
          ownedPane: ownedBrowser,
          // Next to the session; the user's focus stays where it is.
          openPane: (url, owner) => openOwnedBrowser(url, owner, false),
          navigate: (paneId, url) => setWb((w) => updatePane(w, paneId, { browserUrl: url })),
          controller: (paneId) => browserControllers.get(paneId),
          confirmOpen: (url) => confirmOpen("browser", url, from),
        },
        request,
        from,
      ),
  })

  /*
   * A dev server a session started (S46 F4, D45): offered, not opened. The
   * session that wants its pane asks with `@ade browser open`.
   */
  const [devOffers, setDevOffers] = createSignal<DevServerOffer[]>([])
  const offersSeen = new Set<string>()
  const noticeDevServer = (paneId: string, line: string) => {
    const url = devServerUrl(line)
    if (!url) return
    const pane = wb().panes.find((p) => p.id === paneId && !isPanelPane(p))
    if (!pane || !shouldOffer({ sessionId: paneId, url, seen: offersSeen, ownedUrl: ownedBrowser(paneId)?.browserUrl }))
      return
    offersSeen.add(offerKey(paneId, url))
    setDevOffers((list) =>
      [...list.filter((offer) => offer.sessionId !== paneId), { sessionId: paneId, title: pane.title, url }].slice(-3),
    )
  }
  const acceptDevOffer = (offer: DevServerOffer) => {
    setDevOffers((list) => list.filter((item) => item !== offer))
    const session = wb().panes.find((p) => p.id === offer.sessionId)
    if (!session) return
    const owned = ownedBrowser(session.id)
    if (owned) setWb((w) => ({ ...updatePane(w, owned.id, { browserUrl: offer.url }), focusedId: owned.id }))
    else openOwnedBrowser(offer.url, { id: session.id, title: session.title }, true)
  }

  /*
   * Recording a video of ADE in use (S36).
   *
   * The folder is remembered rather than asked every time: a promo take is
   * started in the middle of doing something, and a dialog in the first second
   * is in the video. `record.folder` changes it.
   */
  const [recordState, setRecordState] = createSignal<RecordState>({ status: "idle" })
  const [recordDir, setRecordDir] = createSignal<string | undefined>(loadRecordDir())
  const [recordQuality, setRecordQuality] = createSignal<RecordQuality>(loadRecordQuality())
  /** The microphone for takes the user starts: off until switched on (`record.mic`). */
  const [recordMic, setRecordMic] = createSignal(loadRecordMic())
  const recorder = createRecorder({
    start: async (target, dir, name, quality) => {
      const host = await getHost()
      if (!host?.recordStart) throw new Error(t("record.desktopOnly"))
      // Covered before the first frame exists, uncovered only once the take is over:
      // two frames, so the covered page is painted before the capture starts.
      coverSecrets(true)
      await new Promise<void>((painted) => requestAnimationFrame(() => requestAnimationFrame(() => painted())))
      try {
        return await host.recordStart(target, dir, name, quality)
      } catch (error) {
        coverSecrets(false)
        throw error
      }
    },
    stop: async () => {
      const host = await getHost()
      if (!host?.recordStop) throw new Error(t("record.desktopOnly"))
      return host.recordStop()
    },
    writeText: async (path, text) => {
      const host = await getHost()
      await host?.recordWrite?.(path, new TextEncoder().encode(text))
    },
    writeBytes: async (path, bytes) => {
      const host = await getHost()
      await host?.recordWrite?.(path, bytes)
    },
    startMic: () => startMicTake(voiceSettings().inputDeviceId),
    frame: (target) => ({
      width: window.innerWidth,
      height: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      ...(target.kind === "pane"
        ? { cropX: target.x, cropY: target.y, cropWidth: target.width, cropHeight: target.height }
        : {}),
    }),
    dir: () => recordDir(),
    quality: () => qualityLevel(recordQuality()),
    now: () => Date.now(),
    onState: setRecordState,
  })

  /** Asks for the folder once, and keeps it for the next takes. */
  // One dialog at a time: a second command while it is open waits for its answer.
  const pickRecordDir = onePickAtATime(async () => {
    const host = await getHost()
    const chosen = await host?.pickDirectory?.(t("record.pickDirTitle"))
    if (!chosen) return undefined
    setRecordDir(chosen)
    saveRecordDir(chosen)
    return chosen
  })

  /*
   * The two recording switches, one pair of functions for both entrances:
   * the palette commands and Registrazione › Registrazione video change the
   * same signals and write the same keys, so neither can show a choice the
   * other does not honour.
   */
  const applyRecordQuality = (next: RecordQuality) => {
    setRecordQuality(next)
    saveRecordQuality(next)
    const level = qualityLevel(next)
    report(t("record.quality.set", qualityLabel(level), sizePerMinute(level)), "info")
  }
  const applyRecordMic = (next: boolean) => {
    setRecordMic(next)
    saveRecordMic(next)
    report(next ? t("record.mic.on") : t("record.mic.off"), "info")
  }

  /*
   * The folder is not made a write root: Rust writes and serves only the
   * files of the takes it started (`record_write`, `ade-media`).
   */
  /*
   * A take still finishing, waited for before ADE closes or updates: finalising runs off the window's thread, so the
   * user can press X meanwhile, and the process ending would lose the video and the tracks written after it.
   */
  const takeFinished = async () => {
    if (recorder.state().status !== "stopping") return
    report(t("record.closingFirst"))
    await Promise.race([recorder.settled(), new Promise((resolve) => setTimeout(resolve, TAKE_CLOSE_LIMIT_MS))])
  }

  const startRecording = async (target: Parameters<typeof recorder.start>[0], options: StartOptions) => {
    if (!recordDir() && !(await pickRecordDir())) return translate(options.language ?? locale(), "record.noFolder")
    return recorder.start(target, options)
  }

  createEffect(() => {
    if (recordState().status === "idle") coverSecrets(false)
  })

  /*
   * A minimised window ends the take: the capture gets no frames then, and a
   * video frozen on the last one is not what anybody meant to record.
   */
  createEffect(() => {
    if (recordState().status !== "recording") return
    const watch = setInterval(() => {
      void getHost()
        .then((host) => host?.recordState?.())
        .then(async (now) => {
          if (!now?.minimized || recordState().status !== "recording") return
          const problem = await recorder.stop()
          report(problem ?? t("record.minimized"), "info")
        })
        .catch(() => {})
    }, 1000)
    onCleanup(() => clearInterval(watch))
  })

  const recordMicOn = () => {
    const now = recordState()
    return now.status !== "idle" && now.recording.mic === true
  }

  /** An agent's take waits here for the user's answer. */
  const [recordAsk, setRecordAsk] = createSignal<{
    target: Parameters<typeof recorder.start>[0]
    asker?: string
    answer: (consent: RecordConsent) => void
  }>()
  const confirmRecording = (target: Parameters<typeof recorder.start>[0], asker: string | undefined) =>
    new Promise<RecordConsent>((resolve) => {
      // One question at a time: a second agent asking meanwhile is refused.
      if (recordAsk()) return resolve({ allowed: false, mic: false })
      setRecordAsk({
        target,
        ...(asker ? { asker } : {}),
        answer: (consent) => {
          setRecordAsk(undefined)
          resolve(consent)
        },
      })
    })

  /** The last take, remembered so "esporta" knows which one. */
  const [lastTake, setLastTake] = createSignal<string | undefined>()
  createEffect(() => {
    const now = recordState()
    if (now.status === "stopping") setLastTake(now.recording.path)
  })

  const [exporting, setExporting] = createSignal(false)
  /** How far the running export is, 0 to 1; the settings panel shows it next to «Annulla». */
  const [exportProgress, setExportProgress] = createSignal(0)
  /** The window is hidden, so the export is held until it is back: the recorder and the media stand still with it. */
  const [exportWaiting, setExportWaiting] = createSignal(false)
  let exportAbort: AbortController | undefined
  /** Stops the running export (MOD-4: it ran for as long as the take, with no way out). */
  const cancelExport = () => exportAbort?.abort()
  /** Writes `<nome>.promo.mp4` beside the take: zoom, click rings, pointer, both tracks. */
  const exportLastTake = async () => {
    const video = lastTake()
    if (!video) return report(t("record.nothingToExport"), "info")
    if (exporting()) return report(t("record.export.busy"), "info")
    const host = await getHost()
    if (!host?.readTextFile || !host.recordWrite) return report(t("record.export.desktopOnly"))
    setExporting(true)
    setExportProgress(0)
    exportAbort = new AbortController()
    report(t("record.exporting"), "info")
    try {
      const file = await host.readTextFile(eventsPathFor(video), EVENTS_MAX_BYTES).catch(() => undefined)
      if (file?.truncated) report(t("record.export.eventsCut"), "info")
      const events = file?.text ?? ""
      const exists = async (path: string) => ((await host.exists?.(path).catch(() => false)) ? path : undefined)
      const mic = (await exists(micPathFor(video, "webm"))) ?? (await exists(micPathFor(video, "m4a")))
      const voice = await exists(voicePathFor(video))
      const level = qualityLevel(recordQuality())
      const result = await exportPromo({
        video,
        eventsText: events,
        ...(voice ? { voice } : {}),
        ...(mic ? { mic } : {}),
        fps: level.fps,
        bitrate: level.bitrate,
        signal: exportAbort.signal,
        onProgress: setExportProgress,
        onHidden: setExportWaiting,
      })
      const out = `${video.replace(/\.mp4$/i, "")}.promo.${result.extension}`
      await host.recordWrite(out, result.bytes)
      report(t("record.export.done", out), "info")
    } catch (failure) {
      report(t("record.export.failed", errorMessage(failure).replace(/\.+$/, "")))
    } finally {
      exportAbort = undefined
      setExportWaiting(false)
      setExporting(false)
    }
  }

  /*
   * What the pointer did, at about a frame's pace, and every click.
   *
   * On the window rather than on each pane: a take follows the user wherever
   * they go, and a listener per pane would miss the space between them.
   */
  const noteMove = (event: PointerEvent) =>
    recorder.note({ kind: "pointer", at: Date.now(), x: Math.round(event.clientX), y: Math.round(event.clientY) })
  const noteClick = (event: PointerEvent) =>
    recorder.note({
      kind: "click",
      at: Date.now(),
      x: Math.round(event.clientX),
      y: Math.round(event.clientY),
      button: event.button === 2 ? "right" : event.button === 1 ? "middle" : "left",
    })
  window.addEventListener("pointermove", noteMove, { passive: true })
  window.addEventListener("pointerdown", noteClick, { passive: true })
  onCleanup(() => {
    window.removeEventListener("pointermove", noteMove)
    window.removeEventListener("pointerdown", noteClick)
  })

  panels.register("record", {
    verbs: RECORD_VERBS,
    run: (request, from) =>
      runRecordRequest(
        request,
        {
          confirm: confirmRecording,
          start: (target, options) => startRecording(target, { mic: options.mic === true, language: options.language }),
          stop: (language) => recorder.stop(language),
          paneRect: (name) => {
            const pane = wb().panes.find((p, index) => p.id === name || p.title === name || String(index + 1) === name)
            if (!pane) return undefined
            const node = document.querySelector(`[data-pane-id="${pane.id}"]`)
            const rect = node?.getBoundingClientRect()
            if (!rect || rect.width < 2 || rect.height < 2) return undefined
            const scale = window.devicePixelRatio || 1
            return {
              x: Math.round(rect.left * scale),
              y: Math.round(rect.top * scale),
              width: Math.round(rect.width * scale),
              height: Math.round(rect.height * scale),
            }
          },
          state: () => {
            const now = recordState()
            return now.status === "recording" ? { recording: true, path: now.recording.path } : { recording: false }
          },
        },
        askerOf(from),
      ).catch((failure: unknown) => ({
        ok: false as const,
        reason: failure instanceof Error ? failure.message : String(failure),
      })),
  })

  /** Announces a newly opened panel to every session currently running. */
  const announceToAll = (panel: string) => {
    for (const id of running.keys()) announcePanels(id, panel)
  }

  /** The native picker, narrowed to what a webview will actually play. */
  const pickVideo = async () => {
    const host = await getHost()
    return host?.pickFile?.({
      title: t("picker.video"),
      filters: [{ name: t("picker.video.filter"), extensions: [...PLAYABLE_EXTENSIONS] }],
    })
  }

  /** The native picker, narrowed to the formats the 3D panel reads. */
  const pickModel = async () => {
    const host = await getHost()
    return host?.pickFile?.({
      title: t("picker.model"),
      filters: [{ name: t("picker.model.filter"), extensions: [...MODEL_EXTENSIONS] }],
    })
  }

  /** Opens a 3D panel on `path`, or focuses the one already showing it. */
  const openModel = (path: string) => {
    const existing = paneShowing(wb().panes, "model", path)
    if (existing) {
      setWb((w) => ({ ...w, focusedId: existing.id }))
      return
    }
    setWb((w) =>
      addPane(w, {
        id: newPaneId("m"),
        title: path ? (path.split(/[\\/]/).pop() ?? t("newPane.model")) : t("newPane.model"),
        status: "working",
        model: "—",
        mode: "model",
        modelPath: path,
        ...here(),
        lines: [],
      }),
    )
  }

  /** A video panel on `path`, or the one already playing it. */
  const openVideo = (path: string) => {
    const existing = paneShowing(wb().panes, "video", path)
    if (existing) {
      setWb((w) => ({ ...w, focusedId: existing.id }))
      return
    }
    setWb((w) =>
      addPane(w, {
        id: newPaneId("v"),
        title: path.split(/[\\/]/).pop() ?? t("pane.video.title"),
        status: "working",
        model: "—",
        mode: "video",
        videoPath: path,
        ...here(),
        lines: [],
      }),
    )
  }

  /**
   * Where the open project serves its app, read from its own config.
   *
   * Three small files, read when a simulator opens; any that is missing is
   * simply not evidence.
   */
  const guessServers = async () => {
    const host = await getHost()
    const root = project()?.root
    if (!host?.readTextFile || !root) return []
    const base = root.replace(/[/\\]+$/, "")
    const read = (relative: string) =>
      host.readTextFile!(`${base}/${relative}`, 256_000).then(
        (file) => file.text,
        () => undefined,
      )
    const [packageJson, tauriConf, appJson] = await Promise.all([
      read("package.json"),
      read("src-tauri/tauri.conf.json"),
      read("app.json"),
    ])
    return guessDevServers({ packageJson, tauriConf, appJson })
  }

  /*
   * Decisions: the register in `.ade/decisions.jsonl`, a badge in the bar
   * while any waits for the user, the window that goes through them one at a
   * time, and the panel with all of them. See `decisions/`.
   *
   * An answer given here is appended to the register and then typed into the
   * Master session as a `risolta` line, when that session is running and
   * between turns; until then it waits in an outbox that survives a restart.
   */
  // Which pane asked, as ADE wrote it: a `fromPane` written by hand in a register is not trusted.
  const askers = askerLedger(() => (typeof localStorage === "undefined" ? undefined : localStorage))
  // And the answers ADE's own buttons wrote: a line of the user's that is not among them is shown as reported (SEC-3).
  const answers = answerLedger(() => (typeof localStorage === "undefined" ? undefined : localStorage))
  const decisionsRegister = createDecisionsRegister({
    vouch: (path, events) => answers.vouch(path, askers.vouch(path, events)),
    remember: answers.remember,
    path: () => {
      const root = project()?.root
      return root ? decisionsPath(root) : undefined
    },
    io: async () => {
      const host = await getHost()
      if (!host?.readTextFile || !host.writeTextFile) return undefined
      return {
        readTextFile: (path: string, maxBytes?: number) => host.readTextFile!(path, maxBytes),
        writeTextFile: (path: string, contents: string) => host.writeTextFile!(path, contents),
        ...(host.appendTextFile
          ? { appendTextFile: (path: string, text: string) => host.appendTextFile!(path, text) }
          : {}),
        ...(host.readDir ? { readDir: (path: string) => host.readDir!(path) } : {}),
      }
    },
  })

  const [decisionsOutbox, setDecisionsOutbox] = createSignal<OutboxItem[]>(
    (() => {
      try {
        return parseOutbox(localStorage.getItem(OUTBOX_KEY))
      } catch {
        return []
      }
    })(),
  )
  const saveDecisionsOutbox = (items: OutboxItem[]) => {
    setDecisionsOutbox(items)
    try {
      localStorage.setItem(OUTBOX_KEY, JSON.stringify(items))
    } catch {}
  }

  /*
   * Who receives a project's answers is the user's choice, per register, by
   * pane id. No session is picked by its title: with nobody chosen, answers
   * wait in the outbox and the panel says so.
   */
  const [decisionsRecipients, setDecisionsRecipients] = createSignal<Record<string, RecipientChoice>>(
    (() => {
      try {
        return parseRecipients(localStorage.getItem(RECIPIENT_KEY))
      } catch {
        return {}
      }
    })(),
  )
  // Two panes of the same title are told apart in «Risposte a», «→» and «chiesta da» (`distinctNames`).
  const paneNames = () => distinctNames(mailPanes())
  const decisionCandidates = () =>
    mailPanes().map((pane) => ({
      id: pane.id,
      title: paneNames().get(pane.id) ?? pane.title,
      project: pane.project,
      running: isRunning(pane.id),
    }))
  const decisionRecipient = () => {
    const path = decisionsRegister.path()
    return resolveRecipient(decisionCandidates(), path ? decisionsRecipients()[path] : undefined)
  }
  const chooseDecisionsRecipient = (id: string | undefined) => {
    const path = decisionsRegister.path()
    if (!path) return
    const pane = id ? decisionCandidates().find((candidate) => candidate.id === id) : undefined
    const next = chooseRecipient(decisionsRecipients(), path, pane ? { id: pane.id, title: pane.title } : undefined)
    setDecisionsRecipients(next)
    try {
      localStorage.setItem(RECIPIENT_KEY, JSON.stringify(next))
    } catch {}
    void deliverDecisions()
  }

  let deliveringDecisions = false
  const deliverDecisions = async () => {
    const path = decisionsRegister.path()
    const state = decisionsRegister.state()
    if (!path || !state || deliveringDecisions) return
    const kept = pruneOutbox(decisionsOutbox(), path, state.decisions)
    if (kept.length !== decisionsOutbox().length) saveDecisionsOutbox(kept)
    const pending = pendingFor(kept, path)
    if (pending.length === 0) return
    const currentTarget = decisionRecipient()
    const candidates = decisionCandidates()
    const host = await getHost()
    if (!host) return
    deliveringDecisions = true
    try {
      for (const item of pending) {
        const decision = state.decisions.find((entry) => entry.k === item.k)
        if (!decision) continue
        if (!mayDeliver(item, decision.answer)) continue
        const target = resolveDeliveryTarget(item, candidates, currentTarget)
        if (!target || !running.has(target.id) || !(await freeNow(host, target.id))) continue
        // Through the inbox when the line is long (a note of a few paragraphs), like every other message.
        if (
          (await deliverText(host, target.id, item.text ?? deliveryLine(decision), {
            id: `decisione-${decision.k}`,
            kind: "send",
            from: "",
          })) !== "given"
        )
          continue
        const stored = decisionsOutbox().find(
          (entry) => entry.path === item.path && entry.k === item.k && entry.answeredAt === item.answeredAt,
        )
        if (stored)
          saveDecisionsOutbox(
            markDelivered(decisionsOutbox(), stored, { id: target.id, title: target.title }, Date.now()),
          )
        appendLine(
          target.id,
          item.kind === "riaperta"
            ? t("decisions.reopened.delivered", decision.k)
            : t("decisions.delivered", decision.k),
          "note",
          "ade",
        )
      }
    } finally {
      deliveringDecisions = false
    }
  }

  const decisionsHub = createDecisionsHub({
    register: decisionsRegister,
    recipient: decisionRecipient,
    sessions: decisionCandidates,
    choose: chooseDecisionsRecipient,
    delivery: (decision) => deliveryState(decisionsOutbox(), decisionsRegister.path() ?? "", decision),
    onAnswered: (decision, event) => {
      const path = decisionsRegister.path()
      if (!path) return
      saveDecisionsOutbox(
        // To the pane that asked, when the event says which (`answerItem`).
        enqueue(decisionsOutbox(), answerItem(path, decision, event.at, Date.now())),
      )
      void deliverDecisions()
    },
    onReopened: (decision, deliveredTo, deliveredToId) => {
      const path = decisionsRegister.path()
      if (!path) return
      saveDecisionsOutbox(
        enqueue(decisionsOutbox(), {
          path,
          k: decision.k,
          answeredAt: new Date().toISOString(),
          queuedAt: Date.now(),
          kind: "riaperta",
          text: reopenLine(decision.k),
          to: deliveredTo,
          ...(deliveredToId ? { toId: deliveredToId } : {}),
        }),
      )
      void deliverDecisions()
    },
  })

  /*
   * Design: the register in `.ade/design.jsonl`, a badge in the bar
   * while any proposal waits for the user, the window that goes through them one at a
   * time, and the panel with all of them. See `design/`.
   */
  const designRegister = createDesignRegister({
    vouch: (path, events) => answers.vouch(path, askers.vouch(path, events)),
    remember: answers.remember,
    path: () => {
      const root = project()?.root
      return root ? designPath(root) : undefined
    },
    io: async () => {
      const host = await getHost()
      if (!host?.readTextFile || !host.writeTextFile) return undefined
      return {
        readTextFile: (path: string, maxBytes?: number) => host.readTextFile!(path, maxBytes),
        writeTextFile: (path: string, contents: string) => host.writeTextFile!(path, contents),
        ...(host.appendTextFile
          ? { appendTextFile: (path: string, text: string) => host.appendTextFile!(path, text) }
          : {}),
        ...(host.readDir ? { readDir: (path: string) => host.readDir!(path) } : {}),
      }
    },
  })

  const [designOutbox, setDesignOutbox] = createSignal<OutboxItem[]>(
    (() => {
      try {
        return parseDesignOutbox(localStorage.getItem(DESIGN_OUTBOX_KEY))
      } catch {
        return []
      }
    })(),
  )
  const saveDesignOutbox = (items: OutboxItem[]) => {
    setDesignOutbox(items)
    try {
      localStorage.setItem(DESIGN_OUTBOX_KEY, JSON.stringify(items))
    } catch {}
  }

  // The answers this ADE gave and that still stand are its own clicks: they do not turn into «riportata» at the update (SEC-3).
  answers.seed([...decisionsOutbox(), ...designOutbox()])

  const [designRecipients, setDesignRecipients] = createSignal<Record<string, RecipientChoice>>(
    (() => {
      try {
        return parseDesignRecipients(localStorage.getItem(DESIGN_RECIPIENT_KEY))
      } catch {
        return {}
      }
    })(),
  )
  const designCandidates = () =>
    mailPanes().map((pane) => ({
      id: pane.id,
      title: paneNames().get(pane.id) ?? pane.title,
      project: pane.project,
      running: isRunning(pane.id),
    }))
  const designRecipient = () => {
    const path = designRegister.path()
    return resolveDesignRecipient(designCandidates(), path ? designRecipients()[path] : undefined)
  }
  const chooseDesignRecipientAction = (id: string | undefined) => {
    const path = designRegister.path()
    if (!path) return
    const pane = id ? designCandidates().find((candidate) => candidate.id === id) : undefined
    const next = chooseDesignRecipient(designRecipients(), path, pane ? { id: pane.id, title: pane.title } : undefined)
    setDesignRecipients(next)
    try {
      localStorage.setItem(DESIGN_RECIPIENT_KEY, JSON.stringify(next))
    } catch {}
    void deliverDesign()
  }

  /*
   * The sessions waiting in `ade-msg design proponi --attendi` or `design
   * attendi`: each a request id the choice is written to (`design/waiters.ts`).
   * Kept like the outbox, so a reload neither forgets one nor types twice.
   */
  const [designWaiters, setDesignWaiters] = createSignal<DesignWaiter[]>(
    (() => {
      try {
        return pruneDesignWaiters(parseDesignWaiters(localStorage.getItem(DESIGN_WAITERS_KEY)), Date.now())
      } catch {
        return []
      }
    })(),
  )
  const saveDesignWaiters = (items: DesignWaiter[]) => {
    setDesignWaiters(items)
    try {
      localStorage.setItem(DESIGN_WAITERS_KEY, JSON.stringify(items))
    } catch {}
  }

  /*
   * The choice, to every script waiting for it. Marked written before
   * anything else, so the delivery pass that follows holds the typed line
   * (`holdsDelivery`); the file itself is written after, and a failure frees
   * the line again.
   */
  const answerDesignWaiters = (path: string, proposal: DesignProposal) => {
    const answer = proposal.answer
    if (!answer) return
    const now = Date.now()
    const waiting = designWaitingFor(designWaiters(), path, proposal.k, now)
    if (waiting.length === 0) return
    saveDesignWaiters(
      markDesignWaitersWritten(
        designWaiters(),
        waiting.map((waiter) => waiter.id),
        answer.at,
        now,
      ),
    )
    void getHost().then(async (host) => {
      for (const waiter of waiting) {
        const line = choiceLine(proposal, waiter.folder)
        const written =
          line !== undefined && host?.mailboxResult
            ? await host.mailboxResult(waiter.id, line).then(
                () => true,
                () => false,
              )
            : false
        if (!written) saveDesignWaiters(dropDesignWaiters(designWaiters(), [waiter.id]))
      }
      void deliverDesign()
    })
  }

  /*
   * After `CLAIM_MS`, whether each script took its answer. Taken: the answer
   * is delivered, to the pane that waited, and its line is never typed. Not
   * taken: ADE has it back (kept as `.closed` for a script that returns), and
   * the line goes out as it always did.
   */
  let settlingDesignWaiters = false
  const settleDesignWaiters = async () => {
    const due = dueDesignWaiters(designWaiters(), Date.now())
    if (due.length === 0 || settlingDesignWaiters) return
    const host = await getHost()
    if (!host?.mailboxResultReclaim) return
    settlingDesignWaiters = true
    try {
      for (const waiter of due) {
        const back = await host.mailboxResultReclaim(waiter.id).catch(() => undefined)
        // A failed check proves nothing: asked again on the next pass, until the waiter is given up and the line typed.
        if (back === undefined) {
          if (designGivenUp(waiter, Date.now())) saveDesignWaiters(dropDesignWaiters(designWaiters(), [waiter.id]))
          continue
        }
        saveDesignWaiters(dropDesignWaiters(designWaiters(), [waiter.id]))
        if (back !== null) continue
        const item = designOutbox().find(
          (entry) =>
            entry.path === waiter.path &&
            entry.k === waiter.k &&
            entry.answeredAt === waiter.answeredAt &&
            entry.deliveredAt === undefined,
        )
        const pane = wb().panes.find((candidate) => candidate.id === waiter.from)
        const title = paneNames().get(waiter.from) ?? pane?.title ?? waiter.from
        if (item) saveDesignOutbox(markDesignDelivered(designOutbox(), item, { id: waiter.from, title }, Date.now()))
        if (pane) appendLine(pane.id, t("design.waiter.taken", waiter.k), "note", "ade")
      }
    } finally {
      settlingDesignWaiters = false
    }
    void deliverDesign()
  }

  let deliveringDesign = false
  const deliverDesign = async () => {
    const path = designRegister.path()
    const state = designRegister.state()
    if (!path || !state || deliveringDesign) return
    const kept = pruneDesignOutbox(designOutbox(), path, state.proposals)
    if (kept.length !== designOutbox().length) saveDesignOutbox(kept)
    // An answer a waiting script may be taking is not typed while it can (`design/waiters.ts`).
    const pending = pendingForDesign(kept, path).filter(
      (item) => item.kind === "riaperta" || !holdsDesignDelivery(designWaiters(), item, Date.now()),
    )
    if (pending.length === 0) return
    const currentTarget = designRecipient()
    const candidates = designCandidates()
    const host = await getHost()
    if (!host) return
    deliveringDesign = true
    try {
      for (const item of pending) {
        const proposal = state.proposals.find((entry) => entry.k === item.k)
        if (!proposal) continue
        if (!mayDeliver(item, proposal.answer)) continue
        const target = resolveDesignDeliveryTarget(item, candidates, currentTarget)
        if (!target || !running.has(target.id) || !(await freeNow(host, target.id))) continue
        if (
          (await deliverText(host, target.id, item.text ?? designDeliveryLine(proposal), {
            id: `design-${proposal.k}`,
            kind: "send",
            from: "",
          })) !== "given"
        )
          continue
        const stored = designOutbox().find(
          (entry) => entry.path === item.path && entry.k === item.k && entry.answeredAt === item.answeredAt,
        )
        if (stored)
          saveDesignOutbox(
            markDesignDelivered(designOutbox(), stored, { id: target.id, title: target.title }, Date.now()),
          )
        appendLine(
          target.id,
          item.kind === "riaperta"
            ? t("design.reopened.delivered", proposal.k)
            : t("design.delivery.done", target.title, formatDesignMoment(Date.now(), new Date())),
          "note",
          "ade",
        )
      }
    } finally {
      deliveringDesign = false
    }
  }

  const designHub = createDesignHub({
    register: designRegister,
    projectRoot: () => project()?.root,
    recipient: designRecipient,
    sessions: designCandidates,
    choose: chooseDesignRecipientAction,
    delivery: (proposal) => designDeliveryState(designOutbox(), designRegister.path() ?? "", proposal),
    onAnswered: (proposal, event) => {
      const path = designRegister.path()
      if (!path) return
      saveDesignOutbox(enqueueDesign(designOutbox(), designAnswerItem(path, proposal, event.at, Date.now())))
      // Before the delivery pass: a script waiting for this choice gets it, and the line waits for its claim.
      answerDesignWaiters(path, answeredProposal(proposal, event))
      void deliverDesign()
    },
    onReopened: (proposal, deliveredTo, deliveredToId) => {
      const path = designRegister.path()
      if (!path) return
      saveDesignOutbox(
        enqueueDesign(designOutbox(), {
          path,
          k: proposal.k,
          answeredAt: new Date().toISOString(),
          queuedAt: Date.now(),
          kind: "riaperta",
          text: designReopenLine(proposal.k),
          to: deliveredTo,
          ...(deliveredToId ? { toId: deliveredToId } : {}),
        }),
      )
      void deliverDesign()
    },
  })

  /*
   * S41: <html lang> matches the interface, and under "System" a change of
   * the OS language shows at once instead of at the next launch.
   */
  onMount(() => {
    syncDocumentLanguage()
    window.addEventListener("languagechange", refreshSystemLocale)
    onCleanup(() => window.removeEventListener("languagechange", refreshSystemLocale))
  })

  /*
   * The entry to start the decisions or design sheet at.
   */
  const [choiceStart, setChoiceStart] = createSignal<string>()
  const [decisionsOpen, setDecisionsOpen] = createSignal(false)
  const decisionsWaiting = createMemo(
    () => decisionsRegister.state()?.decisions.filter((decision) => decision.status === "aperta").length ?? 0,
  )

  const [designOpen, setDesignOpen] = createSignal(false)
  const designWaiting = createMemo(
    () => designRegister.state()?.proposals.filter((proposal) => proposal.status === "aperta").length ?? 0,
  )
  // Answers recorded but not delivered: the bar says so, even with nothing left open.
  const decisionsQueued = createMemo(
    () =>
      decisionsRegister
        .state()
        ?.decisions.filter(
          (decision) => decision.status === "risposta" && decisionsHub.delivery(decision).state === "in coda",
        ).length ?? 0,
  )
  const designQueued = createMemo(
    () =>
      designRegister
        .state()
        ?.proposals.filter(
          (proposal) =>
            (proposal.status === "risposta" || proposal.status === "giro") &&
            designHub.delivery(proposal).state === "in coda",
        ).length ?? 0,
  )
  const settledDecisionsQueued = createSettled(() => decisionsQueued())
  const settledDesignQueued = createSettled(() => designQueued())

  const [decisionsAttention, setDecisionsAttention] = createSignal(false)
  const [designAttention, setDesignAttention] = createSignal(false)

  const decisionsTracker = createOpenKeyTracker<{ k: string; title: string }>()
  const designTracker = createOpenKeyTracker<{ k: string; title: string }>()

  createEffect(() => {
    const path = decisionsRegister.loadedPath()
    if (!path) {
      decisionsTracker.reset()
      return
    }
    const openItems = (decisionsRegister.state()?.decisions ?? []).filter((d) => d.status === "aperta")
    const fresh = decisionsTracker.update(path, openItems)
    if (fresh.length > 0) {
      setDecisionsAttention(true)
      for (const item of fresh) {
        toast.show(t("decisions.notice.toTake", item.title))
      }
    } else if (openItems.length === 0) {
      setDecisionsAttention(false)
    }
  })

  createEffect(() => {
    const path = designRegister.loadedPath()
    if (!path) {
      designTracker.reset()
      return
    }
    const openItems = (designRegister.state()?.proposals ?? []).filter((p) => p.status === "aperta")
    const fresh = designTracker.update(path, openItems)
    if (fresh.length > 0) {
      setDesignAttention(true)
      for (const item of fresh) {
        toast.show(t("design.notice.toChoose", item.title))
      }
    } else if (openItems.length === 0) {
      setDesignAttention(false)
    }
  })

  createEffect(() => {
    if (decisionsOpen()) setDecisionsAttention(false)
  })
  createEffect(() => {
    if (designOpen()) setDesignAttention(false)
  })

  onMount(() => {
    // One pass and one listing of `.ade/` for both registers (P1-C2c).
    onCleanup(
      watchRegisters([decisionsRegister, designRegister, sheetWatch], async () => {
        const host = await getHost()
        return host?.readDir ? (path: string) => host.readDir!(path) : undefined
      }),
    )
    // Only does work while an answer is waiting to go out.
    onCleanup(
      every(
        3000,
        () => {
          void deliverDecisions()
          void settleDesignWaiters()
          void deliverDesign()
        },
        { whenHidden: 15_000 },
      ),
    )
  })

  /** Opens the Design panel, or focuses the one already open. */
  const openDesignPane = () => {
    const existing = wb().panes.find((pane) => pane.mode === "design")
    if (existing) {
      setWb((w) => ({ ...w, view: "code", focusedId: existing.id }))
      return
    }
    setWb((w) => ({
      ...addPane(w, {
        id: newPaneId("des"),
        title: t("design.title"),
        status: "working",
        model: "—",
        mode: "design",
        ...here(),
        lines: [],
      }),
      view: "code",
    }))
  }

  /**
   * Opens the RaguVerse panel, or takes the user to the one already open: it lives in the project it was opened
   * in, and focusing a panel of another project showed nothing.
   */
  const openRaguversePane = async () => {
    const opening = raguverseOpening(wb().panes, project()?.root, pathEquals)
    if (opening.kind === "focus") {
      if (opening.switchTo) await switchProjectTo(opening.switchTo)
      setStarting(false)
      setWb((w) => ({ ...w, view: "code", focusedId: opening.id }))
      return
    }
    setWb((w) => ({
      ...addPane(w, {
        id: newPaneId("nv"),
        title: "RagùVerse",
        status: "working",
        model: "—",
        mode: "raguverse",
        ...here(),
        lines: [],
      }),
      view: "code",
    }))
  }

  /** Opens the Decisions panel, or focuses the one already open. */
  const openDecisionsPane = () => {
    const existing = wb().panes.find((pane) => pane.mode === "decisions")
    if (existing) {
      setWb((w) => ({ ...w, view: "code", focusedId: existing.id }))
      return
    }
    setWb((w) => ({
      ...addPane(w, {
        id: newPaneId("d"),
        title: t("decisions.title"),
        status: "working",
        model: "—",
        mode: "decisions",
        ...here(),
        lines: [],
      }),
      view: "code",
    }))
  }

  const handleOpenDecisions = () => {
    setDecisionsAttention(false)
    if (decisionsOpen()) {
      setDecisionsOpen(false)
      return
    }
    const first = decisionsRegister.state()?.decisions.find((d) => d.status === "aperta")
    if (first) {
      setChoiceStart(first.k)
      setDecisionsOpen(true)
    } else {
      openDecisionsPane()
    }
  }

  const handleOpenDesign = () => {
    setDesignAttention(false)
    if (designOpen()) {
      setDesignOpen(false)
      return
    }
    const first = designRegister.state()?.proposals.find((p) => p.status === "aperta")
    if (first) {
      setChoiceStart(first.k)
      setDesignOpen(true)
    } else {
      openDesignPane()
    }
  }

  const queueItems = createMemo<PillTabItem[]>(() => {
    const decWaiting = decisionsWaiting()
    const decQueued = settledDecisionsQueued()
    const desWaiting = designWaiting()
    const desQueued = settledDesignQueued()

    return [
      {
        id: "decisions",
        family: "decisions",
        label: t("decisions.title"),
        shortLabel: t("decisions.shortTitle"),
        badge: decWaiting > 0 ? decWaiting : undefined,
        attention: decisionsAttention(),
        active: decisionsOpen() || wb().panes.some((p) => p.mode === "decisions"),
        title: queueItemLabel("decisions", decWaiting, decQueued),
        ariaLabel: queueItemLabel("decisions", decWaiting, decQueued),
      },
      {
        id: "design",
        family: "design",
        label: t("design.title"),
        shortLabel: t("design.shortTitle"),
        badge: desWaiting > 0 ? desWaiting : undefined,
        attention: designAttention(),
        active: designOpen() || wb().panes.some((p) => p.mode === "design"),
        title: queueItemLabel("design", desWaiting, desQueued),
        ariaLabel: queueItemLabel("design", desWaiting, desQueued),
      },
    ]
  })

  const onSelectQueue = (id: string) => {
    if (id === "decisions") handleOpenDecisions()
    else if (id === "design") handleOpenDesign()
  }

  /**
   * Writes a captured frame next to the project, and says where it went.
   *
   * Inside the project rather than the screenshots folder: the frame is
   * evidence about the thing being built, the agent is about to be handed
   * the path, and `write_bytes` only writes inside the roots this window has
   * declared — which the screenshots folder is not.
   */
  const captureFrame = async (name: string, png: Uint8Array): Promise<string> => {
    const host = await getHost()
    const root = project()?.root
    if (!host?.writeBytes || !root) throw new Error(t("workbench.error.noOpenProject"))
    const path = `${root.replace(/[/\\]+$/, "")}/.ade/frames/${name}`
    const failure = await host.writeBytes(path, png)
    if (failure) throw new Error(failure)
    // `.ade/` is only ignored by git once a spawn or `memory` has said so: a frame captured first would show in `git status`
    // (full review 2026-10-06, sessions 15).
    await excludeAdeResults(host, root).catch(() => {})
    return path
  }

  /*
   * Panel answers waiting for their pane (`createPendingPanelReplies`, which says
   * why each of its rules is there).
   *
   * Not `heldLines`: those are mail, they are persisted so a suspended session
   * finds them on the next start, and a panel answer persisted would be typed
   * into a session that stopped waiting minutes ago — a stale answer arriving as
   * a new turn of the user's. This one lives minutes at most, and only while the
   * pane is not free: the agent is blocked on its stdin until it goes, so the
   * retry is not politeness, it is the delivery.
   */
  const pendingPanelReplies = createPendingPanelReplies<SpawnedSession>()

  /*
   * The requests of an agent that draws its screen with the cursor (ragu),
   * which never reach `onLine` as a line: read from the screen once the pane
   * goes quiet (`panels/screen-requests.ts`, which says why each rule is there).
   */
  const onAlternateScreen = (paneId: string) =>
    hasTerminal(paneId) && getTerminal(paneId).terminal.buffer.active.type === "alternate"
  const screenRequests = createScreenRequests({
    rows: (paneId) => {
      const pane = wb().panes.find((candidate) => candidate.id === paneId)
      // Only from an agent, as on `onLine` (`acceptsRequests`).
      if (!pane || !acceptsRequests(pane.agent ?? pane.model) || !hasTerminal(paneId)) return undefined
      return alternateRows(getTerminal(paneId).terminal)
    },
    onRequest: (paneId, line) => void handlePanelRequest(paneId, line),
  })

  /**
   * Acts on one line of agent output, if it was addressed to a panel.
   *
   * The answer goes back into the pty, not only into the transcript: the
   * agent is blocked on its own stdin waiting for it, and a reply written
   * where only the user can see it leaves the session stopped forever.
   */
  const handlePanelRequest = async (paneId: string, line: string) => {
    const handled = await panels.handle(line, paneId)
    if (!handled) return
    // A skipped line is said in the transcript only: typed back, the TUI would redraw it.
    if ("skipped" in handled) return appendLine(paneId, handled.skipped, "note", "ade")
    // Written to the transcript too, because what an agent did to a panel is
    // something the user has to be able to see afterwards.
    appendLine(paneId, handled.reply, "note", "ade")
    const session = running.get(paneId)
    if (!session) return
    /*
     * Typed like every other line, and that is the whole of the change: the road
     * through `typeLine` is the line queue, the paste, the wait, `questionOpen` and
     * the Enter check, and writing the pty here went past all of them. An agent
     * that printed an `@ade` line and then asked for a permission used to have
     * this answer typed over the prompt, and its Enter confirmed the selected
     * choice — a numbered option list makes it worse, because a reply beginning
     * with a digit picks one.
     */
    const hold = panelReplyHold({
      alive: running.get(paneId) === session,
      typing: lineBegun(paneId),
      questionOpen: heldByQuestion(paneId),
    })
    if (hold) {
      pendingPanelReplies.queue(paneId, session, handled.reply)
      return appendLine(paneId, t("note.panelReplyHeld", hold), "note", "ade")
    }
    /*
     * Something already waiting for this pane: this answer goes to the end of that
     * list and the round writes them in order. Typing it straight out here would
     * overtake the ones before it, and if it could not be given it would be
     * dropped — the check after the write used to see the *older* answers waiting
     * and read them as a reason to leave this one out, when it is the newest of
     * the three.
     */
    if (!pendingPanelReplies.admit(paneId, session, handled.reply)) return
    // Out of the waiting before it is typed, so the round below cannot send it a
    // second time while this one is still in the queue.
    pendingPanelReplies.take(paneId, handled.reply)
    void typeLine(session, handled.reply, { unlessBusy: true }).then((given) => {
      // Given, nothing to retry. Not given, back in the waiting with the age it
      // was made at, where the round will find it in the right place in the order.
      if (given) return
      pendingPanelReplies.restore(paneId, session, handled.reply, Date.now())
    })
  }

  /** Types the panel answers whose pane has gone free, and keeps or drops the rest. */
  const flushPanelReplies = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>) => {
    const now = Date.now()
    for (const paneId of pendingPanelReplies.panes()) {
      const session = running.get(paneId)
      // A pane closed, or restarted or resumed: the same id, a process that never
      // asked for these answers.
      if (!session || session !== pendingPanelReplies.sessionOf(paneId)) {
        pendingPanelReplies.forget(paneId)
        continue
      }
      // Ageing first, so a pane that stays busy for an hour gives its answers up
      // instead of keeping them until the heat death of the app.
      const { waits, stale } = pendingPanelReplies.claim(paneId, now)
      if (stale > 0) appendLine(paneId, t("note.panelReplyStale", stale), "note", "ade")
      if (waits.length === 0) continue
      if (!(await freeNow(host, paneId)) || linesInFlight.has(paneId)) continue
      for (const wait of waits) {
        pendingPanelReplies.take(paneId, wait.text)
        const outcome = await typeLineOutcome(session, wait.text, { unlessBusy: true })
        if (deliveryResult(outcome, running.get(paneId) === session) !== "held") continue
        // Not given — a prompt opened again, or the user is typing: back in the
        // waiting, still as old as it was, so it cannot be kept alive by trying,
        // and in the place that age puts it, so the answers asked after it do not
        // overtake it (`restore`).
        pendingPanelReplies.restore(paneId, session, wait.text, wait.at)
        // And the round stops here, which is the other half of the same thing:
        // `restore` puts the order back for the next round, and this stops the
        // one after it from sending a later answer off while this one is still
        // unanswered. Either alone leaves an inversion, one round apart.
        break
      }
    }
  }

  /*
   * A request from a browser pane (S46): the details and the picture go in
   * the project's `.ade/browser/`, and one line waits for the session's turn
   * to end, like a message from another session.
   */
  const sendBrowserRequest = async (
    to: string,
    request: BrowserRequest,
    capture: { crop: Rect; redact: Rect[]; scale: number },
  ): Promise<{ ok: true } | { ok: false; reason: string; stopped?: boolean }> => {
    const target = wb().panes.find((pane) => pane.id === to && !isPanelPane(pane))
    if (!target || !running.has(to)) return { ok: false, reason: t("browser.send.stopped"), stopped: true }
    const host = await getHost()
    const root = project()?.root?.replace(/\\/g, "/").replace(/\/+$/, "")
    if (!host?.writeTextFile || !root) return { ok: false, reason: t("browser.send.noProject") }
    const at = new Date()
    const stem = requestStem(at, request.paneTitle)
    const dir = `${root}/.ade/browser`
    let shot: { path: string } | { error: string }
    try {
      shot = host.browserShot
        ? { path: (await host.browserShot({ path: `${dir}/${stem}.png`, ...capture })).path }
        : { error: t("browser.shot.unavailable") }
    } catch (error) {
      shot = { error: error instanceof Error ? error.message : String(error) }
    }
    // Requests are working notes, not project files.
    if (host.exists && !(await host.exists(`${dir}/.gitignore`).catch(() => true))) {
      await host.writeTextFile(`${dir}/.gitignore`, "*\n")
    }
    const details = `${dir}/${stem}.md`
    const failure = await host.writeTextFile(details, formatRequestDetails(request, { at, shot }))
    if (failure) return { ok: false, reason: failure }
    heldLines.push({ paneId: to, text: formatRequestLine(request, details) })
    tellPane(to, t("note.browserRequest", request.paneTitle))
    return { ok: true }
  }

  /*
   * A design sheet's notes, to the session that wrote the sheet (piece 2): the
   * Markdown file beside the sheet, and one line that points at it. Only the
   * pane's «Invia» button calls this, and the recipient is the session saved
   * by `ade-msg design` or the one the user picked, never one the page names.
   */
  const sendSheetNotes = async (
    paneId: string,
    to?: string,
  ): Promise<{ ok: true; title: string } | { ok: false; reason: string; stopped?: boolean }> => {
    const sheet = wb().panes.find((pane) => pane.id === paneId)?.designSheet
    const notes = sheet?.notes ?? []
    if (!sheet || notes.length === 0) return { ok: false, reason: t("sheet.notes.none") }
    const target = to ?? sheet.from
    const session = wb().panes.find((pane) => pane.id === target && !isPanelPane(pane))
    if (!session || !running.has(target)) return { ok: false, reason: t("browser.send.stopped"), stopped: true }
    const host = await getHost()
    if (!host?.writeTextFile) return { ok: false, reason: t("browser.send.noProject") }
    const at = new Date()
    const failure = await host.writeTextFile(notesFilePath(sheet.file, at), formatNotesFile(sheet.file, notes, at))
    if (failure) return { ok: false, reason: failure }
    heldLines.push({
      paneId: target,
      text: formatNotesLine(sheet.file, notes.length, notesFileRelative(sheet.file, at)),
    })
    tellPane(target, t("note.sheetNotes", sheetLabel(sheet)))
    // Sent: the list empties, and a session the user picked is where the next notes go.
    const { notes: _sent, ...kept } = sheet
    setWb((w) => updatePane(w, paneId, { designSheet: { ...kept, from: target } }))
    return { ok: true, title: session.title }
  }

  // The surface going away without the page (a hot update of this file) ends them too: see `RunningSessions`.
  const running = new RunningSessions()
  onCleanup(() => running.endAll())
  // A page held for seconds is what the mail waits behind, whoever held it: said in the log, with the time.
  onCleanup(watchLongTasks((text) => console.error(text)))
  // The panes being started back (`reopen`, the restore): recorded before their awaits, not after (ALTO 3).
  const reopening = oneAtATime()
  /** The panes the boot means to start and has not finished starting: mail for them waits (`waitsForStart`). */
  const restorePlanned = new Set<string>()
  /** Why the host refused each pane's last start (`onRefused`), so `ade-msg spawn` can tell its sender. Cleared when a start begins. */
  const startRefusals = new Map<string, string>()
  const [runningTick, setRunningTick] = createSignal(0)
  const touchRunning = () => setRunningTick((n) => n + 1)
  const isRunning = (id: string) => {
    runningTick()
    return running.has(id)
  }
  /** Suspended by the user (P1-C6): its mail waits for "Riprendi", and nothing wakes it. */
  const isSuspendedPane = (paneId: string) => wb().panes.some((pane) => pane.id === paneId && pane.suspended)

  /*
   * Messages between sessions. See `session/mailbox.ts` and `mailbox.rs`.
   *
   * The sessions are the agent panes in grid order — the same order, and so
   * the same numbers, that `ade-msg list` prints — and only a running one
   * can receive: typing into a pane with no process reaches nobody.
   */
  const mailPanes = (): MailPane[] =>
    // Grouped by project, which is also the order `ade-msg list` numbers them in.
    byProject(
      wb()
        .panes.filter((pane) => !isPanelPane(pane) && (pane.agent ?? pane.model))
        .map((pane) => ({
          id: pane.id,
          title: pane.title,
          agent: pane.agent ?? pane.model,
          status: running.has(pane.id) ? pane.status : pane.suspended ? "sospesa" : "chiusa",
          project: pane.workspaceId,
        })),
    )

  const agentOfPane = (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    return pane?.agent ?? pane?.model
  }

  /** Long enough for a TUI's paste detection to close before Enter arrives. */
  const SUBMIT_DELAY_MS = 400
  // When the watch half of the last round ran: see `watchDue`.
  let watchedAt = 0

  /*
   * The text, and the Enter on its own a moment later.
   *
   * Written together, the whole line and its carriage return reach the CLI in
   * one burst, and Claude Code and codex take a burst for a paste: the return
   * becomes part of the pasted text and the line sits in the input box waiting
   * for someone to press Enter. A keystroke that arrives after the paste has
   * settled is a keystroke. False when the session went away in between.
   */
  /*
   * One line at a time per session (`session/line-queue.ts`): the next line
   * starts once the one before has had its Enter, or two texts share one
   * Enter. With `unlessBusy`, the check is made in the queue, at the moment of
   * writing, and the line is dropped (false) if the user has begun a draft or
   * a permission prompt has opened since it was queued (`lineIsTaken`): the
   * caller then does not count it as given.
   */
  const lineQueue = createLineQueue()
  /*
   * A fit that came while `host.spawn` was awaited went to `sessionFor`,
   * found nothing in `running` and was lost; the cell does not change size
   * again, so nothing sent it later (S77). Called right after `running.set`.
   */
  const resyncSize = (paneId: string, session: SpawnedSession, bornAt: { cols: number; rows: number } | undefined) => {
    const now = ptySize(paneId)
    if (now && (now.cols !== bornAt?.cols || now.rows !== bornAt?.rows)) session.resize(now.cols, now.rows)
  }

  /*
   * True when the text reached the input box, with its Enter or without
   * (`lineGiven`): a line held back by a permission prompt is given all the
   * same, and typing it again would put it there twice.
   */
  const typeLine = async (
    session: SpawnedSession,
    text: string,
    options: { unlessBusy?: boolean; intoShell?: boolean; mail?: boolean } = {},
  ): Promise<boolean> => lineGiven(await typeLineOutcome(session, text, options))

  /** The lines queued or being typed, per pane: `freeNow` reads it first. */
  const linesInFlight = createInFlight()

  const typeLineOutcome = (
    session: SpawnedSession,
    text: string,
    /**
     * `intoShell`: a remote session's first step, the agent's command, typed into the shell before there is any agent.
     * `mail`: a message or a first task, the only lines «Consegna ora» lets through: a reminder neither spends it nor passes on it.
     */
    options: { unlessBusy?: boolean; intoShell?: boolean; mail?: boolean } = {},
  ): Promise<LineOutcome> => {
    const paneId = [...running.entries()].find(([, live]) => live === session)?.[0]
    const job = async (): Promise<LineOutcome> => {
      if (
        options.unlessBusy &&
        paneId !== undefined &&
        lineIsTaken({
          typing: lineBegun(paneId),
          permissionPending: !mayType(paneId),
        })
      )
        return "not-typed"
      return typeLineNow(session, text, options.intoShell, options.mail)
    }
    return paneId === undefined ? job() : linesInFlight.track(paneId, lineQueue(paneId, job))
  }

  const typeLineNow = async (
    session: SpawnedSession,
    text: string,
    intoShell = false,
    mail = false,
  ): Promise<LineOutcome> => {
    const line = asOneLine(text)
    const paneId = [...running.entries()].find(([, live]) => live === session)?.[0]
    /*
     * A paste, said as one, when the CLI has asked for that. Claude Code and
     * codex switch bracketed paste on, and then text between the markers is
     * a paste by declaration rather than by guesswork about timing, and the
     * Enter after it is a keystroke once the program has taken the paste in
     * (`pasteSettled`: a fixed 120 ms lost the Enter of every long message to
     * codex and agy). Otherwise: the text, and Enter
     * after a wait that grows with the line — a thousand characters with the
     * reply contract were still being taken in when a fixed 400 ms Enter came.
     */
    const bracketed = paneId !== undefined && pasteModes.on(paneId)
    // A message that quotes an `@ade` line must not run it when the TUI echoes it.
    if (paneId !== undefined) {
      panels.newTurn(paneId)
      panels.typed(paneId, line)
    }
    const typedAt = Date.now()
    const alive = () => [...running.values()].includes(session)
    // «Consegna ora»: this one line goes on the user's word, with its Enter, on whatever shows then. Spent here.
    const armed = mail && paneId !== undefined && deliverNow.take(paneId, typedAt)
    const typedDuring = () => paneId !== undefined && typedSince(records.typed.get(paneId), typedAt)
    // Passing the box on the user's word, or before there is any agent: the reading of menus alone can still stop it.
    const pastBox = armed || intoShell
    const boxPane = paneId !== undefined && !pastBox && composerNow(paneId) !== undefined ? paneId : undefined
    let stuck = false
    let textGone = false
    // The box as it stands just before the Enter: only that line staying is ADE's.
    let lineAtEnter: string | undefined
    enterStuck.delete(session)
    lineSender.delete(session)
    latestLine.set(session, typedAt)
    /*
     * The Enter is pressed only if no permission prompt opened during the
     * wait (B1 bis): it would confirm the selected choice. The text stays in
     * the box, and the pane says why it was not sent.
     */
    const outcome = await typeThenEnter({
      text: bracketed ? `${ESC}[200~${line}${ESC}[201~` : line,
      write: (data) => {
        // The text, past the gate: from here on the menu it may be typed under does not change the answer.
        if (!textGone && paneId !== undefined && hasTerminal(paneId)) menuHold.lineTyped(paneId, getTerminal(paneId).terminal)
        textGone = true
        return session.write(data)
      },
      wait: async () => {
        if (!bracketed)
          return void (await new Promise((resolve) =>
            setTimeout(resolve, Math.min(2500, SUBMIT_DELAY_MS + line.length)),
          ))
        while (alive() && !pasteSettled({ typedAt, lastOutputAt: lastOutputAt.get(paneId), now: Date.now() })) {
          await new Promise((resolve) => setTimeout(resolve, 25))
        }
      },
      alive,
      permissionOpen: () => paneId !== undefined && (pastBox ? questionOpen(paneId) : !mayType(paneId)),
      // A key of the user's since the text went in: not a draft from before.
      typedDuring,
      ...(boxPane !== undefined
        ? {
            // The box stopped being empty: that is the sign. A dialog over it makes the Enter wait, for so long.
            textShown: async () => {
              const shown = await textInBox({
                read: () => composerNow(boxPane) ?? "none",
                stop: () => !alive() || typedDuring(),
                waiting: () => tellPane(boxPane, t("note.enterWaiting")),
              })
              stuck = shown === "stuck"
              lineAtEnter = boxLine(boxPane)
              return shown
            },
            enterBlocked: () => enterMustWait(boxPane),
          }
        : {}),
    })
    // Only now, as for «Consegna ora» below: its row going back resizes the pane, and an Enter during that was lost on ragu.
    if (boxPane !== undefined) dropPaneNote(boxPane, t("note.enterWaiting"))
    if (paneId !== undefined && outcome === "sent") {
      // A line ADE submits starts a turn exactly as the user's Enter does.
      claims.evidence(paneId)
      markWorking(paneId)
      void confirmSubmitted(paneId, session, typedAt)
      if (lineAtEnter !== undefined) void watchLineStays(paneId, session, typedAt, lineAtEnter)
    }
    // The click was spent on this line: if it did not go, that is said, and the mail is still queued.
    if (paneId !== undefined && armed) {
      // Only now: the note and the button going back resize the pane, and an Enter during that was lost on ragu (live test 5).
      deliverNow.typed(paneId)
      setDeliverNowPanes(new Set(deliverNow.standing()))
      dropPaneNote(paneId, deliverNowNote(paneId))
      if (outcome === "not-typed") tellPane(paneId, t("note.deliverNowLapsed"))
      else dropPaneNote(paneId, t("note.deliverNowLapsed"))
    }
    if (paneId !== undefined && stuck) {
      enterStuck.add(session)
      tellPane(paneId, t("note.enterStuck"))
    } else if (paneId !== undefined && outcome === "typed-no-enter") appendLine(paneId, t("note.enterHeld"), "note", "ade")
    return outcome
  }

  const boxLine = (paneId: string) =>
    composerNow(paneId) === "draft" && hasTerminal(paneId) ? composerRow(getTerminal(paneId).terminal) : undefined
  /** Who sent the last line typed in a session, for when it stays in the box. */
  const lineSender = new WeakMap<SpawnedSession, { from: string; id: string }>()
  const latestLine = new WeakMap<SpawnedSession, number>()
  /**
   * A line ADE typed and pressed Enter on that is still in the box a while later has not gone, and nothing else would say so
   * (`note.enterStuck` is for an Enter never pressed). The pane and the sender are told, and the Enter is left to the user.
   */
  const watchLineStays = async (paneId: string, session: SpawnedSession, typedAt: number, before: string) => {
    const read = () => boxLine(paneId)
    const alive = () => running.get(paneId) === session
    const stop = () => !alive() || latestLine.get(session) !== typedAt || typedSince(records.typed.get(paneId), typedAt)
    if (!(await lineStays({ read, before, stop }))) return
    tellPane(paneId, t("note.enterLost"))
    const sender = lineSender.get(session)
    if (sender) tellSender(sender.from, formatEnterLost(sender.id, mailPanes().find((pane) => pane.id === paneId)), { lost: true })
    // Until the line has gone, whoever sent it: the user's Enter, or the user's clearing it.
    while (alive() && read() !== undefined) await new Promise((resolve) => setTimeout(resolve, 1000))
    dropPaneNote(paneId, t("note.enterLost"))
  }

  /** Lines whose Enter waited as long as it may, by session: read once, by the delivery that tells the sender. */
  const enterStuck = new WeakSet<SpawnedSession>()

  const ESC = String.fromCharCode(27)

  /** Whether each pane's program has bracketed paste on, from the mode switches in its own output. */
  const pasteModes = createPasteModes()

  /**
   * Makes sure a typed line became a turn, where the CLI's hooks can say so.
   *
   * `UserPromptSubmit` runs the moment a prompt is sent. The confirmation
   * window is `HOOK_TIMEOUT` plus 2 s because under load the hook can take
   * several seconds, and an Enter sent before the hook writes lands inside a
   * turn that has already started. We do not use pane output to detect
   * submission: `confirmSubmitted` exists for when CR gets swallowed into a
   * paste, where Claude Code redraws the input box with an extra newline and
   * produces output even though the line was never submitted.
   */
  const confirmSubmitted = async (paneId: string, session: SpawnedSession, typedAt: number) => {
    const host = await getHost()
    const nonce = paneNonces.get(paneId)
    if (!host?.readAgentActivity || !nonce || !hooked(paneId)) return
    for (let attempt = 0; attempt < 2; attempt++) {
      const sentAt = Date.now()
      const deadline = confirmDeadline(sentAt, HOOK_TIMEOUT)
      while (true) {
        await new Promise((resolve) => setTimeout(resolve, 500))
        if (running.get(paneId) !== session || heldByQuestion(paneId)) return
        const activity = await paneActivity(host, paneId, await host.readAgentActivity(nonce))
        const check = submitCheck({ typedAt, activity, now: Date.now(), deadline })
        if (check === "confirmed") {
          activityOf.set(paneId, activity!)
          return
        }
        if (check === "queued") {
          /*
           * Busy from before the line was typed: the CLI queued it behind the
           * current turn, and it will be submitted when that turn ends. An Enter
           * now would land in whatever the turn is doing.
           */
          return
        }
        if (check === "wait") {
          continue
        }
        if (check === "resend") {
          // Not over a prompt (B1 bis), not into the user's draft, and in the pane's queue (`enterAgain`).
          if (!(await pressAgain(paneId, session))) return
          appendLine(paneId, t("note.resent"), "note", "ade")
          break
        }
      }
    }
  }

  /** An Enter on its own, for a line ADE typed and no turn took: see `enterAgain`. */
  const pressAgain = (paneId: string, session: SpawnedSession): Promise<boolean> =>
    enterAgain({
      queue: lineQueue,
      key: paneId,
      write: (data) => session.write(data),
      alive: () => running.get(paneId) === session,
      typing: () => isTyping(records.typed.get(paneId)),
      permissionOpen: () => enterMustWait(paneId),
    })

  /** Messages held for a busy recipient, whose sender has already been told. */
  const held = new Set<string>()
  /** The state last written for a queued request, so a waiter hears about changes only. */
  const heldStates = new Map<string, string>()
  /** Panes told, in their own terminal, that a message waits for the line typed in them. */
  const heldByLineNoted = new Set<string>()
  /** Panes told, in their own terminal, that a message waits for the menu on their screen, and in what words. */
  const heldByMenuNoted = new Map<string, string>()
  const noteHeldByMenu = (paneId: string) => {
    if (heldByMenuNoted.has(paneId)) return
    // An Enter on a dialog of ragu's picks what is highlighted: there the way past it is another.
    const note = t(dialogUp(paneId) ? "note.mailHeldByDialog" : "note.mailHeldByMenu")
    heldByMenuNoted.set(paneId, note)
    tellPane(paneId, note)
  }
  const dropHeldByMenu = (paneId: string) => {
    const note = heldByMenuNoted.get(paneId)
    if (note === undefined) return
    heldByMenuNoted.delete(paneId)
    if (note !== t("note.mailHeldByDialog") || !heldByDialogNoted.has(paneId)) {
      dropPaneNote(paneId, note)
    }
  }
  /*
   * Panes whose process has drawn nothing yet, and since when. What is typed now is read by whatever it opens on, with no
   * screen yet to read that from, so mail waits for the first text as the first task does (`isFree`). A program that never
   * draws would hold it for good: past the opening's deadline the pane says so, once.
   */
  const undrawnSince = new Map<string, number>()
  const heldBySilenceNoted = new Set<string>()
  const silentFor = (paneId: string) => {
    const since = undrawnSince.get(paneId)
    return since !== undefined && running.has(paneId) && !activityOf.has(paneId) ? Date.now() - since : undefined
  }
  /** The mail is on its way: the note about what it waited for goes too (re-review N12). */
  const dropPaneNote = (paneId: string, note: string) =>
    setWb((w) => {
      const pane = w.panes.find((candidate) => candidate.id === paneId)
      return pane?.notices?.includes(note) ? updatePane(w, pane.id, { notices: pane.notices.filter((n) => n !== note) }) : w
    })

  /*
   * The sessions Claude Code lists (`claude agents --json`, documented), so a
   * pane can be addressed by the name the CLI actually kept. Asked at most
   * every few seconds and never waited on for long: a CLI that hangs, is too
   * old to list, or is not installed answers "nobody", and the message is
   * typed as it always was.
   */
  /**
   * Native handoffs waiting for the sender's word. Booked when the receipt
   * goes out, closed by `ade-msg delivered`, by the target's turn hook, or by
   * the clock — the last two so a sender that forgets never leaves the other
   * session without its mail.
   */
  const handoffs = new Map<string, Handoff & { failed?: string; acked?: boolean }>()
  /** Saved with the same care as the requests: a `send` has no other line on disk. */
  let saveHandoffs = () => {}
  /**
   * How each closed handoff ended. The live test showed the target's turn hook
   * confirming a delivery before the sender got round to `ade-msg delivered`,
   * and the sender then read "no handoff waiting" as a failure. A confirmation
   * that arrives after the fact is answered with what happened, not an error.
   */
  const closedHandoffs = new Map<
    string,
    { how: "confermata" | "digitata"; at: number; by?: "mittente"; handoff?: Handoff }
  >()
  /**
   * The permission class each Claude pane showed last in its mode bar (`bypass permissions on`, `manual mode on`). Native mail is
   * chosen only between two panes whose class is known and the same: the CLI answers a sender `success:true` even when the target
   * holds the message behind a dialog (sessioni 2, live proof).
   */
  const paneClasses = new Map<string, PermissionClass>()
  /** The raw tail of each Claude pane, where its mode bar is read: the bar never comes out whole from the line path. */
  const modeTracker = createModeTracker()

  /** Types what a handoff did not deliver, and says so on both sides. */
  const fallBackToTyping = (handoff: Handoff, reason: string) => {
    handoffs.delete(handoff.id)
    saveHandoffs()
    closedHandoffs.set(handoff.id, { how: "digitata", at: Date.now() })
    const request = openRequests.get(handoff.id)
    if (request) {
      request.via = "digitata"
      delete request.acked
      saveRequests()
    }
    heldLines.push({
      paneId: handoff.paneId,
      text: formatFallbackLine(handoff.line, reason),
      ...(handoff.full ? { full: formatFallbackLine(handoff.full, reason) } : {}),
      inbox: { id: handoff.id, kind: handoff.kind, from: handoff.from },
    })
    appendLine(handoff.paneId, t("note.viaFallback", reason), "note", "ade")
    if (running.has(handoff.from)) appendLine(handoff.from, t("note.viaFallback", reason), "note", "ade")
  }

  /** Closes the handoffs the sender confirmed, the hook showed, or the clock ran out on. */
  const settleHandoffs = (now: number) => {
    for (const handoff of [...handoffs.values()]) {
      const outcome = handoffOutcome(
        handoff,
        { ...(handoff.acked ? { acked: true } : {}), ...(handoff.failed !== undefined ? { failed: true } : {}) },
        now,
      )
      if (outcome === "wait") continue
      if (outcome === "fallback") {
        /*
         * Deleted after the work, not before. A held line for a pane that is
         * not running is discarded, and at a restart the panes come back a
         * moment after the handoffs are loaded: the review found an expired
         * handoff lost in the very pass that was recovering it. The handoff
         * stays saved until its pane is alive; only a pane that no longer
         * exists lets it go.
         */
        if (!running.has(handoff.paneId)) {
          if (!wb().panes.some((pane) => pane.id === handoff.paneId)) {
            handoffs.delete(handoff.id)
            saveHandoffs()
          }
          continue
        }
        fallBackToTyping(handoff, handoff.failed || "nessuna conferma dal mittente")
        continue
      }
      handoffs.delete(handoff.id)
      saveHandoffs()
      // Only the sender's word closes a handoff as confirmed (the target's hook is not a witness): kept a while, for a late `no`.
      closedHandoffs.set(handoff.id, { how: "confermata", at: Date.now(), by: "mittente", handoff })
      const request = openRequests.get(handoff.id)
      if (request) {
        request.acked = true
        saveRequests()
      }
      appendLine(handoff.paneId, t("note.viaNativeAck"), "note", "ade")
      if (running.has(handoff.from)) appendLine(handoff.from, t("note.viaNativeAck"), "note", "ade")
    }
  }

  const NATIVE_LIST_TTL_MS = 5_000
  const NATIVE_LIST_TIMEOUT_MS = 3_000
  let nativeList: { at: number; sessions: NativeSession[] | undefined } | undefined
  const listNativeSessions = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
  ): Promise<NativeSession[] | undefined> => {
    const now = Date.now()
    if (nativeList && now - nativeList.at < NATIVE_LIST_TTL_MS) return nativeList.sessions
    // Not `host.run`: that door is git-only by design. The live test of S70
    // found every claude→claude message falling back on "the CLI does not list"
    // because of it, so the listing has a door of its own.
    if (!host.claudeAgents) return undefined
    const listing = host
      .claudeAgents(project()?.root)
      .then((result) => (result.code === 0 ? parseNativeSessions(result.stdout) : undefined))
      .catch(() => undefined)
    const late = new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), NATIVE_LIST_TIMEOUT_MS))
    const sessions = await Promise.race([listing, late])
    nativeList = { at: Date.now(), sessions }
    return sessions
  }
  /** Late replies and updates for a caller that is busy: typed when its turn ends. */
  const heldLines: {
    paneId: string
    text: string
    inbox?: InboxMeta
    /** Its sender has heard that it waits. It is still a message. */
    told?: boolean
    /** A notice from ADE, and no message of anyone's: «Consegna ora» is not for it. */
    notice?: true
    /** When a notice was written: it expires (`session/held-notices.ts`). */
    at?: number
    /** A notice that tells of a message not delivered: it never expires, nor is it cut. */
    lost?: true
    full?: string
    suspended?: true
  }[] = []
  /**
   * Replies to natively delivered requests, kept as files until the caller is
   * free. On the typed route the caller is already blocked in `ade-msg ask`
   * when the answer lands; on the native route it delivered the request itself
   * and reaches `ade-msg wait` a few tool calls later. The live test saw the
   * answer taken back after three seconds, the wait run its 110 s out empty,
   * and the answer typed only then. So: claimed by the wait whenever it starts,
   * taken back and typed only once the caller's turn has ended.
   */
  const lateReplies: { ref: string; callerId: string; from: string; sender: MailPane | undefined }[] = []

  /*
   * How much mail is waiting for each pane, for the badge in its header.
   *
   * Recomputed from the two queues on every pass rather than kept in step by
   * hand at each push and splice: a count that drifts is a badge that lies,
   * and the queues are touched from a dozen places.
   */
  const [mailWaiting, setMailWaiting] = createSignal<Record<string, number>>({})
  const refreshMailWaiting = () => {
    const counts: Record<string, number> = {}
    for (const held of heldLines) counts[held.paneId] = (counts[held.paneId] ?? 0) + 1
    for (const entry of inboxPending) counts[entry.paneId] = (counts[entry.paneId] ?? 0) + 1
    setMailWaiting((current) => {
      const ids = new Set([...Object.keys(current), ...Object.keys(counts)])
      for (const id of ids) if ((current[id] ?? 0) !== (counts[id] ?? 0)) return counts
      return current
    })
  }

  /**
   * Writes into a session's input line on the user's behalf — dropped paths,
   * dictated speech — and counts it as typed, because it is: nothing is
   * submitted until the user says so, and until then the line is theirs.
   *
   * Not over a question, nor when the agent's box is not on screen, and the
   * reason is where the text lands rather than an Enter: `dictationHold` says it
   * at length. The words are not written and the pane says why, so the user
   * answers with the keys or the card's buttons and dictates again afterwards.
   *
   * Says whether the text was written, for a caller that has to tell the user it was not.
   */
  const typeAsUser = (paneId: string, text: string): boolean => {
    const session = running.get(paneId)
    if (!session) return false
    if (dictationHold({ alive: true, questionOpen: questionOpen(paneId) }) || composerNow(paneId) === "none") {
      tellPane(
        paneId,
        hasTerminal(paneId) && refocusedNow(getTerminal(paneId).terminal)
          ? t("note.textHeldByDialog")
          : t("note.dictationHeld"),
      )
      return false
    }
    records.typed.update(paneId, (line) => typedAfter(line, text, Date.now()))
    session.write(text)
    return true
  }

  /**
   * Gives a screenshot to the session that has the focus, from the keyboard: what a drop onto it does, for the
   * people who cannot drag (UX-17, WCAG 2.1.1). The path goes into the line, not submitted, relative to the
   * project and quoted like a dropped one; `false` when no session is there to take it.
   */
  const sendShotToFocused = (path: string): boolean => {
    const paneId = wb().focusedId
    const text = formatDroppedPaths([path], project()?.root)
    if (!paneId || !text || !running.get(paneId)) return false
    // False when the text was held back (a question is open, the agent's box is not on screen, or a dictation is held): the viewer then stays and says so.
    if (!typeAsUser(paneId, `${text} `)) return false
    // The caret goes to the terminal it wrote into, while the viewer is still open: the viewer gives the focus back to
    // whatever last took it from the sheet, so closing it next lands here and not on the tile behind it.
    focusPane(document.querySelector(`[data-pane-id="${paneId}"]`))
    return true
  }

  /**
   * Shows the user what a pane is waiting for, without typing a character.
   *
   * The badge opens into the pane's own transcript: the mail is ADE's to
   * show, and the session reads it when its line is free. Looking is not
   * reading — the badge stays until the session itself takes the mail.
   */
  const showMail = (paneId: string) => {
    const panes = mailPanes()
    const named = (from: string | undefined) => panes.find((pane) => pane.id === from)?.title ?? t("note.mailUnknownSession")
    const waiting = [
      ...heldLines.filter((held) => held.paneId === paneId).map((held) => held.text),
      ...inboxPending
        .filter((entry) => entry.paneId === paneId)
        .map((entry) => t("note.mailLine", named(entry.from), entry.chars)),
    ]
    if (waiting.length === 0) return
    for (const line of waiting) tellPane(paneId, t("note.mailWaiting", clippedForNote(line)))
  }

  /** The activity files, one call a pass; a delivery reuses the pass's read for a second (P1-C2a). */
  let activityReads: { host: object; reads: ActivityReads } | undefined
  /** Lines sent into each pane, so the hook report's check speeds up after one (P1-C2b). */
  const linesSent = new Map<string, number>()
  const readsOf = (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    readOne: (nonce: string) => Promise<string | null>,
  ) => {
    if (activityReads?.host !== host) {
      activityReads = {
        host,
        reads: createActivityReads({
          readOne,
          ...(host.readAgentActivities ? { readMany: host.readAgentActivities } : {}),
        }),
      }
    }
    return activityReads.reads
  }

  /** Whether a pane can be typed into now without interrupting it; reads its turn activity when hooked. */
  const freeNow = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    paneId: string,
    mail = false,
  ): Promise<boolean> => {
    // A line on its way is a turn about to start (`createInFlight`).
    if (linesInFlight.has(paneId)) return false
    // «Consegna ora» says go, for the mail it was pressed for, and the reading of menus alone can still say no.
    if (mail && deliverNow.armed(paneId, Date.now())) return !questionOpen(paneId) && !undrawnSince.has(paneId)
    const isHooked = hooked(paneId)
    let activity = activityOf.get(paneId)
    const nonce = paneNonces.get(paneId)
    if (isHooked && nonce && host.readAgentActivity) {
      activity = keptActivity(
        activity,
        afterInterrupt(
          await paneActivity(host, paneId, await readsOf(host, host.readAgentActivity).read(nonce)),
          interruptSettled.get(paneId),
        ),
      )
      if (activity) activityOf.set(paneId, activity)
      else activityOf.delete(paneId)
    }
    /*
     * The CLI's own hook is certain where the count is a guess: a turn that
     * began after the last keystroke means the line was sent, whatever key
     * emptied it. Heals a count left too high by Ctrl+K, a vim command, or
     * any key `typed-line.ts` does not know — for every CLI that has the hook.
     */
    if (activity?.state === "busy") {
      const submittedAt = activity.at
      records.typed.update(paneId, (line) => submittedSince(line, submittedAt))
    }
    const box = composerNow(paneId)
    logDisagreement(paneId, box)
    return isFree(
      {
        hooked: isHooked,
        // Where the agent's box can be read, only that box says go: no list of menus (`session/composer.ts`).
        permissionPending: box === undefined ? questionOpen(paneId) : box === "none",
        // A line the user began is not the agent being busy, but it is just
        // as much a reason not to type: see `session/typing.ts`.
        typing: lineBegun(paneId),
        boxReady: box === "ready",
        // A turn only output declared and ADE gave up: a TUI that repaints is not busy for that (`OUTPUT_CLAIM_MAX_MS`).
        quarantined: claims.quarantined(paneId),
        // Where a menu drawn with the cursor would show (`screenAsks`): unread, a quiet pane without hooks is not free.
        // Nor with chunks xterm has not parsed: in a window hidden for minutes a menu can have arrived and not be on the screen.
        screenUnread: !hasTerminal(paneId) || unparsed.behind(paneId),
        nothingDrawn: running.has(paneId) && undrawnSince.has(paneId),
        ...(activity ? { activity } : {}),
        ...(lastOutputAt.has(paneId) ? { lastOutputAt: lastOutputAt.get(paneId)! } : {}),
      },
      Date.now(),
    )
  }

  /** Messages taken from the outbox and not delivered yet, oldest first. */
  const mailQueue: { id: string; message: Message; at: number }[] = []

  /*
   * A `send` the voice agent wrote is held here until the user says yes out
   * loud (rilievo 20). `requested` keeps the question from being asked twice
   * while the message waits in the queue on the next passes.
   */
  const voiceSendDecisions = new Map<string, "approved" | "rejected" | "unavailable">()
  const voiceSendRequested = new Set<string>()

  /*
   * What survives a restart, in localStorage: the requests still waiting for
   * an answer, and which session started which with `spawn`. Pane ids survive
   * a restore, so both still point at the right panes afterwards.
   */
  const REQUESTS_KEY = "ade.mailbox.requests"
  const SPAWNED_KEY = "ade.mailbox.spawned"
  const KV_KEY = "ade.mailbox.kv"
  const readStored = (key: string): string | null => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  }
  const writeStored = (key: string, value: string): boolean => {
    try {
      localStorage.setItem(key, value)
      return true
    } catch {
      return false
    }
  }

  /** The `ask` and `spawn` requests still waiting for a reply. */
  const openRequests = new Map<string, OpenRequest>(
    parseOpenRequests(readStored(REQUESTS_KEY)).map((request) => [request.id, request]),
  )
  const saveRequests = () => writeStored(REQUESTS_KEY, JSON.stringify([...openRequests.values()]))

  /*
   * Native handoffs still in the sender's hands, replayed after a restart.
   * The review's serious loss: a `send` booked natively, ADE closed before the
   * sender's `delivered`, and at reopening no clock, no fallback, no trace.
   * Loaded here, they run into the same clock as live ones on the first pass
   * of `settleHandoffs`: one older than the limit is typed, marked as a
   * possible repeat; a younger one keeps waiting for the sender's word.
   */
  const HANDOFFS_KEY = "ade.mailbox.handoffs"
  for (const handoff of parseHandoffs(readStored(HANDOFFS_KEY))) handoffs.set(handoff.id, handoff)
  saveHandoffs = () => writeStored(HANDOFFS_KEY, JSON.stringify([...handoffs.values()]))

  /** Long messages left in an inbox and not yet read (S20). */
  const INBOX_KEY = "ade.mailbox.inbox"
  const inboxPending: InboxEntry[] = parseInbox(readStored(INBOX_KEY))
  const saveInbox = () => writeStored(INBOX_KEY, JSON.stringify(inboxPending))

  /* The mail queued for suspended sessions (P1-C6), read back once the panes are restored. */
  const SUSPENDED_MAIL_KEY = "ade.mailbox.suspended"
  const paneExists = (paneId: string) => wb().panes.some((pane) => pane.id === paneId)
  const saveSuspendedMail = () =>
    writeStored(SUSPENDED_MAIL_KEY, JSON.stringify(suspendedMailToSave(heldLines, paneExists)))

  /*
   * The mail held for a busy session survives a restart of ADE.
   *
   * «ok: in coda» is the receipt a sender gets for a message held until the turn ends, and the sender stops
   * listening there; the message lived only in `mailQueue` and `heldLines`, so a restart lost it and told nobody.
   * Both are written down as soon as a message is taken and whenever one ends, when they changed, and read back once
   * the panes are restored (`restoreMail`).
   */
  const QUEUE_KEY = "ade.mailbox.queue"
  // The queue is written when it changed, and again when a write failed; a failure is told once (WB-13).
  const mailWriter = createChangeWriter(() => report(t("workspace.saveFailed")))
  /** The ids read back from the saved queue: they wait for their pane's process after a start (`waitsForRestore`). */
  const replayedMail = new Set<string>()
  // Nothing is written until what was saved has been read back: an empty queue at boot must not erase it.
  let mailRestored = false
  /** Whether the queue is on disk now: what the native side was told to let go depends on it (`takeMail`). */
  const persistMail = (): boolean => {
    if (!mailRestored) return false
    const queue = queueToSave(mailQueue)
    const now = JSON.stringify([queue, suspendedMailToSave(heldLines, paneExists)])
    return mailWriter.save(now, () => writeStored(QUEUE_KEY, queue) && saveSuspendedMail())
  }
  /**
   * The held mail back, once the panes are: the messages go on waiting for a free session, and a sender is told
   * (never left in silence) of one that is too old to be typed in now.
   */
  const restoreMail = async (host: Awaited<ReturnType<typeof getHost>> | undefined) => {
    const { live, expired } = parseQueue(readStored(QUEUE_KEY), Date.now())
    for (const item of live) {
      // Its sender was told «in coda» before the restart: the outcome is reported where it listens now (`deliverOne`).
      held.add(item.id)
      replayedMail.add(item.id)
      // The native side gives back what the old page had not confirmed: this is that message.
      takenMail.restored(item.id)
      rememberMailSender(item.id, item.message.from)
      mailQueue.push(item)
    }
    for (const { id, message } of expired) {
      rememberMailSender(id, message.from)
      const to = message.kind === "send" || message.kind === "ask" ? message.to : ""
      const title = wb().panes.find((pane) => pane.id === to)?.title ?? to
      const text = `[ade-msg] errore: il messaggio ${id} per "${title}" era in coda da più di dodici ore, quando ADE è stato riavviato: non è stato consegnato`
      if (message.kind === "ask" && host) await settle(host, id, text)
      else tellSender(message.from, text)
    }
    mailRestored = true
  }

  /**
   * Types `line` into `paneId`, or leaves it in the pane's inbox and types a bell.
   *
   * Only a line too long to type safely goes to the inbox (`goesToInbox`); a
   * host without the inbox, or a write that fails, types it as before. False
   * when the session went away.
   *
   * On its way from the first moment, the inbox write included: with the mail no
   * longer in one pass, another part of the round asks `freeNow` while this runs.
   */
  const deliverText = (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    paneId: string,
    line: string,
    meta: InboxMeta,
    /** What the inbox file holds when it differs from the typed line: the same text with its line breaks. */
    full: string = line,
  ): Promise<DeliveryResult> => linesInFlight.track(paneId, deliverTextNow(host, paneId, line, meta, full))

  const deliverTextNow = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    paneId: string,
    line: string,
    meta: InboxMeta,
    full: string,
  ): Promise<DeliveryResult> => {
    const session = running.get(paneId)
    if (!session) return "closed"
    // A prompt open now takes no text at all: the message waits for it to go (`deliveryResult`).
    if (!mayType(paneId, true)) return "held"
    // Given even when a prompt held its Enter back; the sender is told it is waiting.
    const given = (outcome: LineOutcome, stored = false) => {
      if (outcome === "typed-no-enter" && meta.from) {
        appendLine(
          meta.from,
          t("note.enterHeldFor", mailPanes().find((pane) => pane.id === paneId)?.title ?? paneId),
          "note",
          "ade",
        )
      }
      if (outcome === "sent" && meta.from) lineSender.set(session, { from: meta.from, id: meta.id })
      // The Enter gave up waiting for the box: said to the session that sent it, which a note in its pane does not reach.
      if (enterStuck.delete(session) && meta.from) {
        tellSender(meta.from, formatEnterStuck(meta.id, mailPanes().find((pane) => pane.id === paneId)), { lost: true })
      }
      return deliveryResult(outcome, running.get(paneId) === session, stored)
    }
    if (!goesToInbox(line) || !host.mailboxInboxPut || !host.mailboxInboxRead)
      return given(await typeLineOutcome(session, line, { mail: true }))
    const at = Date.now()
    const entry: InboxEntry = {
      id: meta.id,
      paneId,
      name: inboxName(meta.id, at),
      from: meta.from,
      kind: meta.kind,
      chars: full.length,
      at,
      ringAt: at,
      rings: 0,
      sha256: await bodyHash(full),
    }
    const stored = await host.mailboxInboxPut(paneId, entry.name, full).then(
      () => true,
      () => false,
    )
    if (!stored) return given(await typeLineOutcome(session, line, { mail: true }))
    inboxPending.push(entry)
    saveInbox()
    return given(
      await typeLineOutcome(
        session,
        formatBell(
          entry,
          mailPanes().find((pane) => pane.id === meta.from),
          line.length,
        ),
        { mail: true },
      ),
      true,
    )
  }

  /** A notice for whoever sent a message: its session, or the window's notices when none is behind it (`noticeTarget`). */
  const tellSender = (from: string | undefined, text: string, mark?: { lost: true }) => {
    const target = noticeTarget(from, (paneId) => running.has(paneId))
    if (target === "window") report(text, "info")
    else if (target) heldLines.push({ paneId: target.pane, text, notice: true, at: Date.now(), ...mark })
  }

  /** Rings again for unread inbox messages, and tells the sender of one never read. */
  const followInbox = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>, now: number) => {
    const inboxRead = host.mailboxInboxRead
    if (!inboxRead) return
    const paneNamed = (paneId: string) => mailPanes().find((pane) => pane.id === paneId)
    await followInboxRound(
      inboxPending,
      {
        restored: () => mailRestored,
        paneExists,
        stillWanted: (entry) => (entry.kind !== "ask" && entry.kind !== "spawn") || openRequests.has(entry.id),
        session: (paneId) => running.get(paneId),
        readState: (entry) => inboxRead(entry.paneId, entry.name).catch(() => "unread" as const),
        free: async (paneId) => (await freeNow(host, paneId)) && !linesInFlight.has(paneId),
        typing: (paneId) => lineBegun(paneId),
        lost: async (entry) => {
          const reader = paneNamed(entry.paneId)
          appendLine(entry.paneId, t("note.inboxLost", entry.id), "note", "ade")
          if (entry.kind === "ask" || entry.kind === "spawn") {
            if (openRequests.has(entry.id)) await settle(host, entry.id, formatLost(entry, reader))
          } else {
            tellSender(entry.from, formatLost(entry, reader))
          }
        },
        held: (entry) => tellSender(entry.from, formatHeld(entry, paneNamed(entry.paneId))),
        ring: (entry, session) => {
          void typeLine(session, formatBell(entry, paneNamed(entry.from), entry.chars))
          appendLine(entry.paneId, t("note.rang", entry.rings), "note", "ade")
        },
        unread: (entry) => tellSender(entry.from, formatUnread(entry, paneNamed(entry.paneId))),
        save: saveInbox,
      },
      now,
    )
  }
  /*
   * Restored requests count their grace from now, not from when they were
   * made: their sessions are being reopened, and "not running" during that is
   * not "closed".
   */
  const loadedAt = Date.now()

  /** Sessions started with `spawn`: pane id → the pane that started it, the only one that may close it. */
  const spawnedBy = new Map<string, string>(
    (() => {
      try {
        const raw: unknown = JSON.parse(readStored(SPAWNED_KEY) ?? "{}")
        return raw && typeof raw === "object"
          ? Object.entries(raw as Record<string, unknown>).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string",
            )
          : []
      } catch {
        return []
      }
    })(),
  )
  const saveSpawned = () => writeStored(SPAWNED_KEY, JSON.stringify(Object.fromEntries(spawnedBy)))

  /** The shared key-value store, one space per project name. See `session/shared.ts`. */
  let kvStore = parseKvStore(readStored(KV_KEY))
  const saveKv = () => writeStored(KV_KEY, JSON.stringify(kvStore))

  /** Token usage per pane, from each session's transcript, for `ade-msg stats`. */
  const usageOf = new Map<string, TokenUsage>()
  let publishedStats = ""
  const refreshUsage = async () => {
    const host = await getHost()
    if (!host?.transcriptUsage || !host.mailboxPublish) return
    const rows: { title: string; agent: string; project?: string; usage: TokenUsage }[] = []
    for (const pane of wb().panes) {
      const agent = pane.agent ?? pane.model
      if ((agent !== "claude-code" && agent !== "codex") || !pane.resumeId || !pane.cwd || isRemoteRoot(pane.cwd))
        continue
      const usage = await host.transcriptUsage(agent, pane.resumeId, pane.cwd)
      if (usage) usageOf.set(pane.id, usage)
      const known = usageOf.get(pane.id)
      if (known) rows.push({ title: pane.title, agent, project: pane.workspaceId, usage: known })
    }
    const table = statsTable(rows)
    if (table !== publishedStats) {
      publishedStats = table
      await host.mailboxPublish(table, "stats").catch(() => {})
    }
  }

  /** When each pane last printed anything: a session silent for a while has stopped working. */
  const lastOutputAt = new Map<string, number>()
  /** When anything was last typed or sent into each pane: the output after it is its echo. */
  const lastInputAt = new Map<string, number>()
  /** Each idle pane's run of windows with output (`session/output-activity.ts`). */
  const outputRuns = new Map<string, OutputRun>()
  /** Which panes' `working` rests on output alone, and which are quarantined from it (`OUTPUT_CLAIM_MAX_MS`). */
  const claims = createOutputClaims()

  /** Each running pane's hook nonce, and the last turn start or end its hook reported. */
  const paneNonces = new Map<string, string>()
  /*
   * The nonce of a pane's previous spawn, while this one's file is silent: a
   * Prime worker that outlived ADE still writes under it (`activityOrFormer`).
   */
  const formerNonces = new Map<string, string>()
  /** A pane's activity from this spawn's file, or from the previous spawn's while this one is silent. */
  const paneActivity = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    paneId: string,
    text: string | null,
  ): Promise<Activity | undefined> => {
    const resumeId = wb().panes.find((pane) => pane.id === paneId)?.resumeId
    const former = formerNonces.get(paneId)
    // This spawn speaks: the old file has nothing more to say.
    if (text !== null) formerNonces.delete(paneId)
    const formerText =
      text === null && former && resumeId && host.readAgentActivity
        ? await readsOf(host, host.readAgentActivity).read(former)
        : null
    return activityOrFormer(text, formerText, resumeId)
  }
  const activityOf = new Map<string, Activity>()
  /**
   * When ADE last saw a question in each pane open or close by itself, without
   * the hook: a hook written before that is older news (`statusFromActivity`).
   */
  const questionSeenAt = new Map<string, number>()
  /** When each pane was last interrupted by an Esc or a Ctrl-C, typed or sent by `ade-msg interrupt`. */
  const interruptedAt = new Map<string, number>()
  /** The interruption that last ended a hooked pane's turn: older hook reads are its idle (`afterInterrupt`). */
  const interruptSettled = new Map<string, number>()
  const hooked = (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    return paneNonces.has(paneId) && reportsTurns(pane?.agent ?? pane?.model ?? "")
  }

  /*
   * Whether a question is open in a pane, and so nothing may be typed into it or
   * Entered into it: the prompt the screen found, or the one a `Notification` hook
   * reported (`isQuestionOpen`, which says why both are needed).
   *
   * Every place that holds a line, an Enter or a nudge back asks this, and not one
   * of the two sources alone. Reading only the screen is what the first version of
   * the hook did, and it is a hole the size of the thing the hook was added for: the
   * prompt the reading does not recognise — an option list, a live-updating counter,
   * a frame that changed since the pane was sampled — is precisely the prompt a
   * delivery then Enters over, confirming whichever choice was selected. The nudge
   * after 45 s of silence, the re-ring, the Enter of `confirmSubmitted`, the line's
   * own Enter, the free test, the held line, the target of a request, the cancel
   * note, the suspension and the voice alert all come through here. The first time
   * this was reviewed the miss was in `isFree` alone, and the Architect says he had
   * missed the rest here too on the first pass.
   */
  const dialogUp = (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    return hasTerminal(paneId) && dialogOver(getTerminal(paneId).terminal, pane?.agent ?? pane?.model ?? "")
  }
  const questionOpen = (paneId: string) =>
    isQuestionOpen(permissions()[paneId], activityOf.get(paneId)) ||
    modeTracker.heldOpen(paneId) ||
    screenAsks(paneId) ||
    dialogUp(paneId)

  /*
   * The agent's own box, read off the screen when typing is weighed, and never per chunk. What xterm has not parsed may be
   * a dialog over it, and a screen that lags says nothing about now. Undefined for an agent whose box ADE does not know.
   *
   * This is the gate and only the gate: the pane's state, its chip and its notes still go by `questionOpen`, so the user
   * sees that something waits for them.
   */
  const composerNow = (paneId: string): ComposerState | undefined => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    const agent = pane?.agent ?? pane?.model ?? ""
    if (!readsComposer(agent)) return undefined
    if (!running.has(paneId) || !hasTerminal(paneId) || unparsed.behind(paneId)) return "none"
    return composerOf(getTerminal(paneId).terminal, agent)
  }
  /** Whether a line may be typed now, whoever's it is: every road in `typeThenEnter` asks this first. */
  const mayType = (paneId: string, mail = false) =>
    mayTypeNow({
      composer: composerNow(paneId),
      question: questionOpen(paneId),
      nothingDrawn: running.has(paneId) && undrawnSince.has(paneId) && !activityOf.has(paneId),
      armed: mail && deliverNow.armed(paneId, Date.now()),
    })
  const lineBegun = (paneId: string) => lineBegunNow(composerNow(paneId), isTyping(records.typed.get(paneId)))
  const heldByQuestion = (paneId: string) => questionHolds(composerNow(paneId), questionOpen(paneId))
  const enterMustWait = (paneId: string) => enterBlocked(composerNow(paneId), questionOpen(paneId))

  /** The way out when an agent's box is no longer recognised: see `session/deliver-now.ts`. */
  const deliverNow = createDeliverNow()
  const [deliverNowPanes, setDeliverNowPanes] = createSignal<ReadonlySet<string>>(new Set())
  const blindHold = (paneId: string): BlindHold => {
    const box = composerNow(paneId)
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    const agentId = pane?.agent ?? pane?.model ?? ""
    const turn = turnKnown({
      ...(activityOf.has(paneId) ? { activity: activityOf.get(paneId)! } : {}),
      working: pane?.status === "working",
      ...(workingSince.has(paneId) ? { workingSince: workingSince.get(paneId)! } : {}),
      now: Date.now(),
    })
    return {
      blind: blindNow({ box, question: questionOpen(paneId), turn, nothingDrawn: undrawnSince.has(paneId) }),
      ...(box === "draft" ? { line: composerLine(getTerminal(paneId).terminal) } : {}),
      ...(hasTerminal(paneId) &&
      (cursorSaysDialog(getTerminal(paneId).terminal) ||
        refocusedNow(getTerminal(paneId).terminal) ||
        (box === "none" && barModelOrFooter(getTerminal(paneId).terminal, agentId)))
        ? { dialog: true }
        : {}),
    }
  }
  const deliverNowNote = (paneId: string) =>
    t("note.deliverNowOffer", agentLabel(wb().panes.find((pane) => pane.id === paneId)?.agent ?? ""))
  const deliverNowChanged = (paneId: string, change: DeliverNowChange) => {
    if (!change) return
    setDeliverNowPanes(new Set(deliverNow.standing()))
    dropPaneNote(paneId, t("note.deliverNowLapsed"))
    if (change === "withdrawn") return dropPaneNote(paneId, deliverNowNote(paneId))
    tellPane(paneId, deliverNowNote(paneId))
    logComposer(paneId, "offered")
    const agent = agentLabel(wb().panes.find((candidate) => candidate.id === paneId)?.agent ?? "")
    const reader = mailPanes().find((candidate) => candidate.id === paneId)
    for (const from of deliverNow.untold(paneId)) {
      if (from !== paneId) tellSender(from, formatHeldByScreen(agent, reader))
    }
  }
  const heldByDialogNoted = new Set<string>()
  const dropDialogNoteSafe = (paneId: string) => {
    const dialogText = t("note.mailHeldByDialog")
    if (heldByMenuNoted.get(paneId) !== dialogText) {
      dropPaneNote(paneId, dialogText)
    }
    dropPaneNote(paneId, t("task.heldByDialog"))
  }
  const dropHeldByDialog = (paneId: string) => {
    if (heldByDialogNoted.delete(paneId)) {
      dropDialogNoteSafe(paneId)
    }
  }
  /** A round found mail or a first task held for this pane. */
  const noteMailHeld = (paneId: string, from?: string, task = false) => {
    if (composerNow(paneId) === undefined) return
    const hold = blindHold(paneId)
    const key = task ? "task.heldByDialog" : "note.mailHeldByDialog"
    if (hold.blind && hasTerminal(paneId) && refocusedNow(getTerminal(paneId).terminal)) {
      if (!heldByDialogNoted.has(paneId)) {
        heldByDialogNoted.add(paneId)
        tellPane(paneId, t(key))
      }
    } else if (heldByDialogNoted.delete(paneId)) {
      dropDialogNoteSafe(paneId)
    }
    deliverNowChanged(paneId, deliverNow.mailHeld(paneId, hold, Date.now(), from))
  }
  /** A new process on this pane: an offer or a click was about the one before it. */
  const newProcessOnPane = (paneId: string) => {
    deliverNow.forget(paneId)
    setDeliverNowPanes(new Set(deliverNow.standing()))
    dropPaneNote(paneId, deliverNowNote(paneId))
    if (hasTerminal(paneId)) forgetRefocus(getTerminal(paneId).terminal)
    dropHeldByDialog(paneId)
  }
  /** The click: one message, with its Enter, and the action goes. */
  const pressDeliverNow = (paneId: string) => {
    const go = deliverNow.click(paneId, questionOpen(paneId), Date.now())
    setDeliverNowPanes(new Set(deliverNow.standing()))
    // The user has looked at the pane and chosen: the mark of a focus-in (`followKeys`) would make every message ask again.
    if (go && hasTerminal(paneId)) forgetRefocus(getTerminal(paneId).terminal)
    if (go) dropHeldByDialog(paneId)
    // A click that goes keeps note and button until its line has gone (`typeLineNow`).
    if (go) void mailRound(false)
    else if (!deliverNow.standing().includes(paneId)) dropPaneNote(paneId, deliverNowNote(paneId))
  }

  /** Where the box and the reading of menus disagree, the shape goes in the local log: it is how we would know. */
  const logComposer = (paneId: string, reason: ComposerLogReason) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane || !hasTerminal(paneId)) return
    const entry = composerLogEntry(getTerminal(paneId).terminal, pane.agent ?? pane.model ?? "", reason, Date.now())
    writeStored(COMPOSER_LOG_KEY, logWith(readStored(COMPOSER_LOG_KEY), entry))
  }
  const disagreementLoggedAt = new Map<string, number>()
  const logDisagreement = (paneId: string, box: ComposerState | undefined) => {
    if (box === undefined || box === "draft") return
    const now = Date.now()
    const quiet = now - (lastOutputAt.get(paneId) ?? now) >= QUIET_FREE_MS
    const onScreen = modeTracker.heldOpen(paneId) || screenAsks(paneId)
    const reason = disagreement({ box, asked: questionOpen(paneId), onScreen, quiet })
    if (!reason || now - (disagreementLoggedAt.get(paneId) ?? 0) < 5_000) return
    disagreementLoggedAt.set(paneId, now)
    logComposer(paneId, reason)
  }

  /*
   * Whether `key` typed now is the answer to a menu: for `typedAfter`, which then does not count the first key as a draft.
   * Narrower than `questionOpen`, which holds mail: the hook's `permission` stays in the file until the turn ends (the
   * hook writes nothing at the answer), so it counts only while the pane is still `waiting`, which the first key
   * (`promptAnswered`) turns off. The dialog window is live, and stands as it is (review B1).
   *
   * What the screen shows may be the words of a menu in a reply, over a composer. There only a key the menu names is an
   * answer: any other is the start of the user's line, and the mail must not land after it, whatever then becomes of
   * those words (review of menu-posta, B2).
   */
  const menuOnScreen = (paneId: string, key: string) => {
    // Where the box can be read: a key that lands anywhere else is in no line.
    const box = composerNow(paneId)
    if (box !== undefined) return box === "none"
    const waiting = wb().panes.find((candidate) => candidate.id === paneId)?.status === "waiting"
    const byHook = waiting && isQuestionOpen(permissions()[paneId], activityOf.get(paneId))
    if (byHook || modeTracker.heldOpen(paneId)) return true
    const menu = screenMenu(paneId)
    return menu !== undefined && menuNames(menu, key)
  }

  /*
   * A menu drawn with the cursor (codex, OpenCode, ragu without its plugin, a trust dialog), which the line stream
   * never sees whole: read off the pane's screen whenever typing is weighed (`session/screen-question.ts`, SES-3). It
   * holds the Enter; it is not offered to the voice to answer, its keys are arrows.
   */
  const screenMenu = (paneId: string) => {
    if (!running.has(paneId) || !hasTerminal(paneId)) return undefined
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    const menu = pane && menuHold.waiting(paneId, getTerminal(paneId).terminal, pane.agent ?? pane.model)
    if (!menu) return undefined
    // With lines below it, where the CLI reports its turns: a turn over is not waiting on what it left on the screen.
    return menu.under === 0 || !(hooked(paneId) && activityOf.get(paneId)?.state === "idle") ? menu : undefined
  }
  const screenAsks = (paneId: string) => screenMenu(paneId) !== undefined
  /** Which menu on a screen still waits: the keys the user gave it say (`createMenuHold`). */
  const menuHold = createMenuHold()
  /** What has arrived and xterm has not parsed: the screen says nothing about it yet. */
  const unparsed = createUnparsed()
  /** An Enter of the user's on its way to the pane, or an answer of the voice's: said before it is written. */
  const menuEnter = (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane || !hasTerminal(paneId)) return
    menuHold.enterTyped(paneId, getTerminal(paneId).terminal, pane.agent ?? pane.model)
    // Into a screen that then shows nothing new: no output will come to read it.
    watchScreen(paneId)
  }

  /*
   * The pane's status, from its screen (live test of 2026-11-02, FAIL 1).
   *
   * `watchForPermission` reads the stream, which loses a menu with a line printed below it and takes the pane back to
   * working. Read after xterm has parsed, because until then the screen is the one before; at most once per
   * `SCREEN_STATUS_MS` while output flows, because a flood parses dozens of chunks a second and the search is per row.
   * Not where the hook reports turns: there the hook says what the pane is doing, and the words of a menu in a reply
   * do not put it on «Permesso». What holds the mail is `questionOpen`, read at the moment of typing, and not this.
   */
  const SCREEN_STATUS_MS = 250
  const screenWaiting = new Set<string>()
  const screenReads = new Map<string, ReturnType<typeof setTimeout>>()
  const watchScreen = (paneId: string) => {
    if (screenReads.has(paneId)) return
    screenReads.set(
      paneId,
      setTimeout(() => {
        screenReads.delete(paneId)
        readScreenStatus(paneId)
      }, SCREEN_STATUS_MS),
    )
  }
  const readScreenStatus = (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane || (pane.agent ?? pane.model) === "terminal") return void screenWaiting.delete(paneId)
    const waiting = !(hooked(paneId) && activityOf.has(paneId)) && screenAsks(paneId)
    const next = statusFromScreen({
      waiting,
      wasWaiting: screenWaiting.has(paneId),
      status: pane.status,
      other: permissions()[paneId] !== undefined || activityOf.get(paneId)?.state === "permission",
    })
    if (waiting) screenWaiting.add(paneId)
    else screenWaiting.delete(paneId)
    // Answered: the note goes at once, and the mail on the next round.
    if (heldByMenuNoted.has(paneId) && !questionOpen(paneId)) dropHeldByMenu(paneId)
    if (hasTerminal(paneId) && !refocusedNow(getTerminal(paneId).terminal)) dropHeldByDialog(paneId)
    if (next === "waiting") {
      // A new question: the key that answered the last one is not this one's answer (re-review B7).
      records.typed.update(paneId, questionOpened)
      questionSeenAt.set(paneId, Date.now())
      setWb((w) => updatePane(w, paneId, { status: "waiting", activity: "permission" }))
    } else if (next === "working") {
      questionSeenAt.set(paneId, Date.now())
      setWb((w) => updatePane(w, paneId, { status: "working", activity: "running" }))
      settleWhenQuiet(paneId)
    }
  }
  onCleanup(() => {
    for (const read of screenReads.values()) clearTimeout(read)
    screenReads.clear()
  })

  /*
   * One secret per spawn, in that process tree's environment only. A pane id
   * is public — `ade-msg list` prints them — so a `from` counts as the sender
   * only when the token that came with it is this pane's.
   */
  const paneTokens = new Map<string, string>()
  /** A pane's tokens of its earlier processes, newest first: they open what was sealed then, and prove nothing now. */
  const retiredTokens = new Map<string, string[]>()
  const MAX_RETIRED_TOKENS = 8
  const mintPaneToken = (paneId: string) => {
    const old = paneTokens.get(paneId)
    if (old) retiredTokens.set(paneId, [old, ...(retiredTokens.get(paneId) ?? [])].slice(0, MAX_RETIRED_TOKENS))
    const token = newNonce()
    paneTokens.set(paneId, token)
    return token
  }
  /**
   * The token for a pane's new process. Its unread long messages were sealed for the process before: sealed again here,
   * before it starts, or it would take them for false and ADE would close its requests as lost.
   */
  const freshPaneToken = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>, paneId: string) => {
    const token = mintPaneToken(paneId)
    if (rearmInbox(inboxPending, paneId)) saveInbox()
    const entries = inboxEntriesOf(inboxPending, paneId)
    const { mailboxInboxText: read, mailboxInboxPut: put } = host
    if (entries.length > 0 && read && put) {
      const adopted = await resealUnread(entries, retiredTokens.get(paneId) ?? [], {
        read: (name) => read(paneId, name),
        write: (name, body) => put(paneId, name, body),
      })
      // An entry saved before the hash was kept was taken on its word, once: it has its hash now.
      for (const { name, sha256 } of adopted) {
        const kept = inboxPending.find((entry) => entry.paneId === paneId && entry.name === name)
        if (kept) kept.sha256 = sha256
      }
      if (adopted.length > 0) saveInbox()
    }
    return token
  }
  /** A pane's token, or a background turn's (voice agent, bot) registered for its length. What proves a sender. */
  const tokenOfSender = (paneId: string) => (running.has(paneId) ? paneTokens.get(paneId) : senderToken(paneId))
  /** What seals for a pane: its last token even while it is not running, since it may start again and read this. */
  const sealingToken = (paneId: string) => paneTokens.get(paneId) ?? senderToken(paneId)
  /** Who sent each message taken: what ADE writes for a message's id is sealed with that sender's key (`mail-seal.ts`). */
  const mailSenders = new Map<string, string>()
  const rememberMailSender = (id: string, from: string) => {
    if (!from) return
    mailSenders.set(id, from)
    if (mailSenders.size > 5000) mailSenders.delete(mailSenders.keys().next().value!)
  }
  /** The ids of the messages taken lately: a copy of one posted again is not carried out twice (`firstTime`). */
  const mailSeen = new Map<string, number>()
  /** What the page has had from the outbox: a message handed over again is not carried out twice (`session/mail-taken.ts`). */
  const takenMail = createTakenMail()
  /** A message that has ended is confirmed by that: with storage refusing the queue, no save ever would. */
  const confirmTaken = (id: string) =>
    void getHost()
      .then((host) => host?.mailboxTaken?.([id]))
      .catch(() => {})
  /** The held lines being typed: out of `heldLines` for the moment, and back there if a prompt holds them. */
  const heldBeingTyped = new Set<string>()
  const waitingHere = waitingIn(mailQueue, heldLines, heldBeingTyped)
  // The asker first: a message's id is the sender's to choose, and one posted with the id of an open request must not get its answer.
  const paneOfMail = (id: string) =>
    openRequests.get(id)?.from || mailSenders.get(id) || designWaiters().find((waiter) => waiter.id === id)?.from
  useMailKeys({
    forRequest: (id) => {
      const pane = paneOfMail(id)
      return pane ? sealingToken(pane) : undefined
    },
    everyForRequest: (id) => {
      const pane = paneOfMail(id)
      const current = pane && sealingToken(pane)
      return pane ? [...(current ? [current] : []), ...(retiredTokens.get(pane) ?? [])] : []
    },
    forPane: sealingToken,
  })

  /** How long a reply may sit unclaimed before it is typed into the caller instead. */
  const CLAIM_WINDOW_MS = 3000
  /** How long a session that replied with `--close` keeps running, so its own `ade-msg reply` can finish. */
  const AUTO_CLOSE_DELAY_MS = 2500

  // Nor an app run as a server (T3 Code): an agent asking for help wants another agent.
  const SPAWNABLE = AGENTS.filter((agent) => agent.id !== "terminal" && agent.kind !== "app")

  /*
   * The quota rule for spawn (S9, `session/quota-pick.ts`).
   *
   * The report is read again at the moment of the spawn rather than taken from
   * the last tick: a choice of agent made on a reading thirty seconds old can
   * send work to a provider that has just run out. No timer is started on the
   * picker's account, and a read that hangs gives up rather than hold the spawn.
   */
  setProviderPicker(async (input) => {
    const store = await freshSharedQuota()
    return pickByQuota(input, store.snapshot(), store.now())
  })
  onCleanup(() => setProviderPicker())

  /** The cap on sessions `spawn` keeps open at once: none by default (the depth stops a cascade); a whole number above zero in `ade.mailbox.maxSpawned` in localStorage sets one. */
  const maxSpawned = () => spawnLimit(readStored("ade.mailbox.maxSpawned"))

  const targetOf = (request: OpenRequest) => ({
    running: running.has(request.to),
    suspended: isSuspendedPane(request.to),
    relaunching: running.relaunching(request.to),
    permissionPending: heldByQuestion(request.to),
    lastOutputAt: lastOutputAt.get(request.to),
    activity: activityOf.get(request.to),
    hooked: hooked(request.to),
    waitingOnOthers: [...openRequests.values()].some((other) => other.from === request.to),
    // A line the user began there: nothing is typed over it (the reminders and the time notes).
    typing: lineBegun(request.to),
    ...(folderChanges.has(request.to) ? { lastWriteAt: folderChanges.get(request.to)!.changedAt } : {}),
  })

  /*
   * Whether a long turn is changing its folder, for "forse bloccata" (S21).
   *
   * Looked at only for a session already busy half the wedge time, and at
   * most every five minutes: a `git status` snapshot, and the time it last
   * differed. The first look counts from the start of the turn, so a turn
   * that has written nothing since its baseline reads as silent.
   */
  const folderChanges = new Map<string, { snapshot: string; changedAt: number; checkedAt: number }>()
  const watchFolders = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>, now: number) => {
    if (!host.run) return
    for (const request of openRequests.values()) {
      const activity = activityOf.get(request.to)
      if (activity?.state !== "busy" || now - activity.at < WEDGE_MS / 2) {
        folderChanges.delete(request.to)
        continue
      }
      const seen = folderChanges.get(request.to)
      if (seen && now - seen.checkedAt < 5 * 60_000) continue
      const pane = wb().panes.find((candidate) => candidate.id === request.to)
      const dir = pane?.worktree ?? pane?.cwd
      if (!dir) continue
      const status = await host.run("git", ["status", "--porcelain"], dir).catch(() => undefined)
      if (!status || status.code !== 0) continue
      const snapshot = status.stdout
      folderChanges.set(request.to, {
        snapshot,
        checkedAt: now,
        changedAt: !seen ? activity.at : seen.snapshot !== snapshot ? now : seen.changedAt,
      })
    }
  }

  /** Open decisions from the team board's `status/*.log`, read at most once a minute. */
  let decisions: OpenDecision[] = []
  let decisionsReadAt = 0
  const readDecisions = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>, now: number) => {
    const current = project()
    if (now - decisionsReadAt < 60_000 || !current || current.remote || !host.readDir || !host.readTextFile) return
    decisionsReadAt = now
    const logs: { spec: string; text: string }[] = []
    for (const board of boardCandidates(current.root)) {
      const dir = `${board.replace(/[\\/][^\\/]+$/, "")}/status`
      const entries = await host.readDir(dir).catch(() => [])
      for (const entry of entries) {
        if (entry.is_dir || !entry.name.endsWith(".log")) continue
        const text = await host
          .readTextFile(entry.path)
          .then((read) => read.text)
          .catch(() => "")
        logs.push({ spec: entry.name.slice(0, -4), text })
      }
      if (entries.length) break
    }
    decisions = openDecisions(logs)
  }

  /*
   * The branch a session shows is the one it is working on.
   *
   * It used to be the launch folder's forever, so a session that moved into a
   * worktree kept showing the main tree's branch. The hook reports the
   * agent's working directory each turn; when it changes, its branch is
   * asked of git once and put on the pane. Sessions without hooks keep the
   * branch they were started with, which for a `spawn --worktree` already is
   * the worktree's.
   */
  const cwdSeen = new Map<string, string>()
  const followCwd = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>, paneId: string, cwd: string) => {
    const seen = cwdSeen.get(paneId)
    if (seen !== undefined && sameDir(seen, cwd)) return
    cwdSeen.set(paneId, cwd)
    const result = await host.run("git", ["rev-parse", "--abbrev-ref", "HEAD"], cwd).catch(() => undefined)
    const branch = result && result.code === 0 ? result.stdout.trim() : ""
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane || !branch || branch === "HEAD" || pane.tree?.branch === branch) return
    setWb((w) => updatePane(w, paneId, { tree: { branch, fidelity: "full", note: t("pane.tree.workingIn", cwd) } }))
  }

  /** When each pane was last set working, so an older idle from its hook does not end the new turn. */
  const workingSince = new Map<string, number>()
  const markWorking = (paneId: string) => {
    workingSince.set(paneId, Date.now())
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (pane?.status === "idle") setWb((w) => updatePane(w, paneId, { status: "working", activity: "running" }))
    settleWhenQuiet(paneId)
  }

  /** A folder-trust dialog is on the pane's screen: a positive sighting, as the opening poll reads it. */
  const trustDialogUp = (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    return (
      hasTerminal(paneId) &&
      folderTrust(bottomRows(getTerminal(paneId).terminal), pane?.agent ?? pane?.model ?? "") !== undefined
    )
  }
  /** When the user last sent a line in each pane: an opening still waiting is not typed over it (`openingDropReason`). */
  const userSpokeAt = new Map<string, number>()

  /*
   * A line submitted by the user in the pane: Enter in the terminal, or the composer.
   *
   * It went straight to working without `workingSince`, so on the next mail
   * pass the previous turn's Stop counted as newer than the turn just typed and
   * set the pane idle again, until `UserPromptSubmit` came: a flicker of a
   * second or so on every Enter in a hooked Claude Code.
   *
   * An Enter into a prompt only the hook reported is its answer: see `promptAnswered`.
   */
  const turnSubmitted = (paneId: string, line = true) => {
    /*
     * The user's own line, as the keys counted it (`submitsLine`) and the screen allows: an Enter that ADE positively sees going
     * to a window (a login code, a menu, the trust dialog) is for the window, and the opening still goes (`enterIsUsersLine`).
     */
    if (
      enterIsUsersLine({
        sendsLine: line,
        box: composerNow(paneId),
        windowKnown: questionOpen(paneId) || trustDialogUp(paneId),
      })
    )
      userSpokeAt.set(paneId, Date.now())
    promptAnswered(paneId)
    // An Enter ADE saw is evidence, not a guess from output: this turn does not expire (`OUTPUT_CLAIM_MAX_MS`).
    claims.evidence(paneId)
    markWorking(paneId)
  }

  /*
   * A key typed into a prompt only the hook reported: its answer.
   *
   * The screen reading, which closes the prompts it finds, never had this one,
   * and the hook says nothing until the turn ends: without this the pane stayed
   * on «Permesso» for the rest of the turn, after a «1» as after an Enter. The
   * hook's `permission` still keeps mail out until its next write
   * (`isQuestionOpen`); only the status moves.
   */
  const promptAnswered = (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (pane?.status !== "waiting" || permissions()[paneId] || activityOf.get(paneId)?.state !== "permission") return
    questionSeenAt.set(paneId, Date.now())
    setWb((w) => updatePane(w, paneId, { status: "working", activity: "running" }))
  }

  /*
   * The turn activity of every running session with hooks, each mail pass.
   *
   * Not only of those that owe an answer: the status in the sidebar and in
   * `ade-msg list` comes from here, and a session is at work whoever started
   * its turn. One small file read per hooked session.
   */
  const readActivities = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>) => {
    if (!host.readAgentActivity) return
    const hookedPanes = [...running.keys()].flatMap((paneId) => {
      const nonce = paneNonces.get(paneId)
      return nonce && hooked(paneId) ? [{ paneId, nonce }] : []
    })
    const texts = await readsOf(host, host.readAgentActivity).readAll(hookedPanes.map((entry) => entry.nonce))
    for (const [index, { paneId }] of hookedPanes.entries()) {
      const pane = wb().panes.find((candidate) => candidate.id === paneId)
      const read = afterInterrupt(await paneActivity(host, paneId, texts[index] ?? null), interruptSettled.get(paneId))
      if (!read) {
        // Gone or unreadable: a busy stays busy, an old idle would let mail in mid-turn.
        const kept = keptActivity(activityOf.get(paneId), read)
        if (kept) activityOf.set(paneId, kept)
        else activityOf.delete(paneId)
        continue
      }
      const activity = read
      activityOf.set(paneId, activity)
      if (activity.cwd && pane) void followCwd(host, pane.id, activity.cwd)
      if (permissions()[paneId] && hookClosesScreenPrompt(activity, questionSeenAt.get(paneId))) {
        permissions.forget(paneId)
        // What is still in the window was answered: not to be found again on the next line.
        rawWindows.forget(paneId)
        if (voiceEngine.isRunning()) void voiceEngine.handlePermissionResolved(paneId)
      }
      const next = pane
        ? statusFromActivity(pane.status, activity, workingSince.get(paneId), questionSeenAt.get(paneId))
        : undefined
      if (next === "waiting") {
        // A new question: the key that answered the last one is not this one's answer (re-review B7).
        records.typed.update(paneId, questionOpened)
        setWb((w) => updatePane(w, paneId, { status: "waiting", activity: "permission" }))
      } else if (next === "working") {
        panels.newTurn(paneId, activity.at)
        workingSince.set(paneId, Date.now())
        setWb((w) => updatePane(w, paneId, { status: "working", activity: "running" }))
      } else if (next === "idle") {
        setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
      }
    }
  }
  const stateOf = (request: OpenRequest, now = Date.now()) =>
    requestState({ ...request, at: Math.max(request.at, loadedAt) }, targetOf(request), now)

  /** The last state written for each request, so a waiter hears about changes only. */
  const statesWritten = new Map<string, string>()
  let publishedRequests = ""

  /** Ends a request: its waiter gets `result`, and nothing about it is kept. */
  const settleOnce = oneSettleAtATime()
  const settle = (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    id: string,
    result?: string,
  ): Promise<boolean> =>
    settleOnce(id, async () => {
      // Its file outlives the request, and is sealed and checked for the same pane after it (after a restart nothing else says whose).
      const asker = openRequests.get(id)?.from
      if (asker) rememberMailSender(id, asker)
      /*
       * The answer first, the closing after. Closing first meant a result that
       * failed to be written left a closed request and, since a closed request
       * takes no second answer, no way to send it again. Now a failed write
       * leaves the request open, and the replier is told to try again.
       */
      if (result !== undefined && host.mailboxResult) {
        try {
          await host.mailboxResult(id, result)
        } catch {
          return false
        }
      }
      const answering = openRequests.get(id)?.to
      openRequests.delete(id)
      saveRequests()
      /*
       * The answer is what ends the turn for a session without turn hooks: with
       * the request gone, `holdsForAnswer` stops holding it at work, and the
       * quiet that follows the reply settles it back to "Disponibile" (S14).
       */
      if (answering) settleWhenQuiet(answering)
      statesWritten.delete(id)
      await host.mailboxState?.(id, "").catch(() => {})
      return true
    })

  /** How deep sessions may start sessions; `ade.mailbox.maxDepth` in localStorage overrides it. */
  const maxDepth = () => {
    const stored = Number(readStored("ade.mailbox.maxDepth"))
    return Number.isInteger(stored) && stored > 0 ? stored : DEFAULT_MAX_DEPTH
  }
  const parentOf = (paneId: string) => spawnedBy.get(paneId)

  /**
   * Why a session's worktree cannot be thrown away yet, or nothing.
   *
   * What firstmate learned the hard way: a worker is torn down when its work
   * has landed, not when it says it is done. Uncommitted changes, or commits
   * on its branch the project's branch does not have, are work that closing
   * would strand.
   */
  const unintegrated = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    paneId: string,
  ): Promise<string | undefined> => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane?.worktree || !host.run) return undefined
    const root = (await projectOfPane(host, paneId))?.root
    return worktreeWork(host.run, { title: pane.title, worktree: pane.worktree, branch: pane.tree?.branch, root })
  }

  /**
   * Closes a spawned session and every session below it, or says why not.
   *
   * Refused when any of them has work not yet integrated, unless forced. A
   * worktree whose work is integrated is removed; one closed by force stays on
   * disk with its branch, because closing a session must never delete work.
   */
  const closeTree = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    paneId: string,
    force: boolean,
  ): Promise<{ closed: string[]; kept: string[]; asking: string[] } | { error: string }> => {
    const ids = [...descendants(paneId, spawnedBy), paneId].filter((id) => wb().panes.some((pane) => pane.id === id))
    const blocked = new Map<string, string>()
    for (const id of ids) {
      const reason = await unintegrated(host, id)
      if (reason) blocked.set(id, reason)
    }
    if (blocked.size > 0 && !force) {
      return {
        error: t("session.cannotClose", [...blocked.values()].join("; ")),
      }
    }
    const closed: string[] = []
    const kept: string[] = []
    const asking: string[] = []
    for (const id of ids) {
      const pane = wb().panes.find((candidate) => candidate.id === id)
      if (!pane) continue
      // An unsaved file waits on the user's answer, and may be kept: not «closed» (review F-confirm, BASSO 1).
      if (buffers()[id]?.dirty) {
        close(id)
        asking.push(pane.title)
        continue
      }
      for (const request of [...openRequests.values()]) {
        // Read again: a reply in its own lane may have closed it during the awaits of this loop.
        if (request.to === id && openRequests.has(request.id))
          await settle(
            host,
            request.id,
            `[ade-msg] richiesta ${request.id} interrotta: la sessione "${pane.title}" è stata chiusa`,
          )
      }
      spawnedBy.delete(id)
      // Already weighed against the work in the worktree above: not asked again. `closeNow` gives the worktree back (or keeps it).
      treeClosing.add(id)
      closer.close(id, { decided: true })
      closed.push(pane.title)
      if (pane.worktree) {
        const outcome = await reclaims.get(id)
        if (outcome?.kind !== "removed") kept.push(pane.worktree)
      }
      treeClosing.delete(id)
    }
    saveSpawned()
    return { closed, kept, asking }
  }

  /** Makes sure `.ade/` (where subagents put long results) is ignored by git in this project. */
  const excludeAdeResults = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>, root: string) => {
    if (!host.run || !host.readTextFile || !host.writeTextFile) return
    const common = await host.run("git", ["rev-parse", "--git-common-dir"], root)
    if (common.code !== 0) return
    const dir = common.stdout.trim()
    const absolute = /^([A-Za-z]:[\\/]|[\\/])/.test(dir) ? dir : `${root}/${dir}`
    const file = `${absolute}/info/exclude`
    const current = await host
      .readTextFile(file)
      .then((read) => read.text)
      .catch(() => "")
    const next = excludeWithAde(current)
    if (next !== undefined) await host.writeTextFile(file, next).catch(() => null)
  }

  /**
   * A message ADE stops waiting for: out of the queue, said in the log and in the bell. Its sender hears of it where
   * it can still hear: the receipt alone reaches nobody once its client has stopped reading (`hangNotice`).
   */
  const giveUpOnMail = (item: (typeof mailQueue)[number], text: string) => {
    const { id, message } = item
    const gone = clientStoppedReading({ id, takenAt: item.at, held: held.has(id), now: Date.now() })
    dropFrom(mailQueue, item)
    persistMail()
    held.delete(id)
    heldStates.delete(id)
    console.error(`ADE: posta ${id}: ${text}`)
    report(t("mail.stuck"))
    void getHost().then((host) => {
      void host?.mailboxReceipt?.(id, text).catch(() => {})
      const notice = hangNotice(message, gone)
      if (notice === "settle-and-tell" && host) void settle(host, id, `[ade-msg] ${text}`)
      if (notice !== "nothing") tellSender(message.from, `[ade-msg] ${text}`)
    })
  }

  /*
   * Who waits behind whom: only what could really collide (`session/mail-lanes.ts`). A `close` removing a worktree
   * holds other closes, not a kv; a paste holds that pane, not the others. A message past its deadline, or one that
   * throws, gets an error receipt and the lane goes on.
   */
  const mailLanes = createMailLanes<(typeof mailQueue)[number]>({
    deliver: async (item) => {
      const host = await getHost()
      return host ? deliverOne(host, item.id, item.message) : false
    },
    laneOf: (item) =>
      mailLane(item.message, (to) => {
        const found = resolveTarget(mailPanes(), to, item.message.from)
        return "error" in found ? undefined : found.pane.id
      }),
    deadlineOf: (item) => mailDeadline(item.message),
    done: (item) => {
      voiceSendDecisions.delete(item.id)
      voiceSendRequested.delete(item.id)
      dropFrom(mailQueue, item)
      // A line held for a suspended session has been told «in coda» and exists only here if the save failed: its copy stays until it leaves.
      // One case is accepted, with nowhere durable to note it: storage refusing, the message typed, and a reload before it is confirmed types it again.
      if (mayConfirmEnded(persistMail(), waitingHere(item.id))) confirmTaken(item.id)
    },
    hung: (item, afterMs) => {
      voiceSendDecisions.delete(item.id)
      voiceSendRequested.delete(item.id)
      giveUpOnMail(item, hungReceipt(item.message.kind, item.id, afterMs))
      confirmTaken(item.id)
    },
    failed: (item, error) => {
      voiceSendDecisions.delete(item.id)
      voiceSendRequested.delete(item.id)
      giveUpOnMail(item, failedReceipt(error))
      confirmTaken(item.id)
    },
  })

  /* A round of the mail, in three parts that never wait for each other (`createMailRound`). */
  const mailPart =
    (part: (host: NonNullable<Awaited<ReturnType<typeof getHost>>>) => Promise<unknown>) => async (): Promise<void> => {
      const host = await getHost()
      if (host?.mailboxTake && host.mailboxReceipt) await part(host)
    }
  const mailRound = createMailRound({
    sessions: () => running.size,
    take: mailPart((host) => takeMail(host)),
    move: mailPart((host) => moveMail(host)),
    watch: mailPart((host) => watchMail(host)),
    // Stops the timer and the native signal alike while an update installs: not during its download (`updateInSteps`).
    paused: () => installingUpdate(),
    onStuck: (part, afterMs) => {
      console.error(`ADE: la posta (${part}) non ha finito in ${afterMs} ms`)
      report(t("mail.stepStuck"))
    },
  })

  /** What came in: out of the outbox, on disk, and started, before anything else is awaited. */
  const takeMail = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>) => {
    // Before the saved queue is read back nothing can be written, and a message confirmed then would be lost.
    if (!mailRestored) return
    const taken = (await host.mailboxTake?.().catch(() => [])) ?? []
    if (taken.length === 0) return
    const { fresh, settled } = takenMail.sort(taken, waitingHere)
    // Into the queue together, after the last proof: during those awaits a round could start the lanes and type a message not yet saved.
    const arrived: typeof mailQueue = []
    for (const { id, body } of fresh) {
      const sealed = splitSealed(body)
      if (!sealed) {
        void host.mailboxReceipt?.(id, UNSEALED_MAIL).catch(() => {})
        continue
      }
      const claimed = claimedSender(sealed.body)
      const proven = await sealedBy(claimed ? tokenOfSender(claimed) : undefined, "outbox", id, sealed).catch(() => false)
      // After the proof: a copy forged with an id anybody can read must not burn that id for the real message.
      const age = proven ? firstTime(mailSeen, id, Date.now()) : "new"
      if (age === "seen") {
        console.error(`ADE: posta ${id}: già presa, non la eseguo di nuovo`)
        continue
      }
      if (proven) rememberMailSender(id, claimed)
      if (age === "old") {
        void host.mailboxReceipt?.(id, "errore: messaggio di più di un'ora fa: non eseguito").catch(() => {})
        continue
      }
      const parsed = parseMessage(sealed.body)
      const message = parsed && verifySender(parsed, proven)
      if (message) arrived.push({ id, message, at: Date.now() })
      else void host.mailboxReceipt?.(id, "errore: messaggio non valido").catch(() => {})
    }
    mailQueue.push(...arrived)
    // The native side has kept them until it hears this: every one, the refused and the copies too, or they come back in 30 s.
    // Only with them saved, or a crash loses what was told «in coda», and before any delivery: what has run must not come back.
    // Saved means `send` and `ask` (`queueToSave`): the other kinds are lost if the page goes first, as a `spawn` run twice would be worse.
    const confirmed = idsToConfirm(persistMail(), taken, settled)
    if (confirmed.length > 0) await host.mailboxTaken?.(confirmed).catch(() => {})
    mailLanes.start(mailQueue)
  }

  /** What moves: the held lines, and the queue's lanes when a session has gone free. Typing is never awaited here. */
  const moveMail = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>) => {
    for (const paneId of deliverNow.lapsed(Date.now())) {
      setDeliverNowPanes(new Set(deliverNow.standing()))
      dropPaneNote(paneId, deliverNowNote(paneId))
      tellPane(paneId, t("note.deliverNowLapsed"))
    }
    for (const paneId of deliverNow.offeredPanes()) {
      deliverNowChanged(paneId, deliverNow.review(paneId, blindHold(paneId), Date.now()))
    }
    for (const item of [...lateReplies]) {
      if (!running.has(item.callerId)) {
        dropFrom(lateReplies, item)
      } else if (await freeNow(host, item.callerId)) {
        if (!dropFrom(lateReplies, item)) continue
        const text = await host.mailboxResultReclaim?.(item.ref).catch(() => null)
        if (text) {
          heldLines.push({
            paneId: item.callerId,
            text: formatLateReply(item.ref, text, item.sender),
            full: formatLateReply(item.ref, text, item.sender, { keepLines: true }),
            inbox: { id: item.ref, kind: "reply", from: item.from },
          })
        }
      }
    }

    for (const [paneId, notices] of expiredNotices(heldLines, Date.now(), (paneId) => running.has(paneId) && blindHold(paneId).blind)) {
      for (const notice of notices) dropFrom(heldLines, notice)
      tellPane(paneId, t("note.noticesExpired", notices.length))
    }

    for (const item of [...heldLines]) {
      const session = running.get(item.paneId)
      if (!session) {
        // A suspended session keeps its mail until the user resumes it, and until it is typed.
        if (keptWithoutProcess(item, { exists: paneExists(item.paneId), suspended: isSuspendedPane(item.paneId) }))
          continue
        dropFrom(heldLines, item)
        if (item.suspended) saveSuspendedMail()
      } else if (!typesMailInto(agentOfPane(item.paneId))) {
        // A shell runs what is typed: the line is shown in the pane as a notice and never given to it.
        if (!dropFrom(heldLines, item)) continue
        if (item.suspended) saveSuspendedMail()
        tellPane(item.paneId, t("note.mailNotTyped", clippedForNote(item.text)))
        // Read again after the await: a lane may have started a line for this pane in the meantime.
      } else if ((await freeNow(host, item.paneId, !item.notice)) && !linesInFlight.has(item.paneId)) {
        if (item.notice) {
          // All that ADE has to say to this pane, in one turn. A later notice of the snapshot finds the line going, and waits.
          const notices = gatherNotices(heldLines, item.paneId)
          if (notices.length === 0) continue
          for (const notice of notices) dropFrom(heldLines, notice)
          dropHeldByMenu(item.paneId)
          dropHeldByDialog(item.paneId)
          void typeLineOutcome(session, joinNotices(notices), { mail: false }).then((outcome) => {
            if (deliveryResult(outcome, running.get(item.paneId) === session) === "held") heldLines.push(...notices)
          })
          continue
        }
        if (!dropFrom(heldLines, item)) continue
        if (item.suspended) saveSuspendedMail()
        dropHeldByMenu(item.paneId)
        dropHeldByDialog(item.paneId)
        const typingId = item.inbox?.id
        if (typingId) heldBeingTyped.add(typingId)
        // Not typed while the session is still there (a prompt opened): back among the held lines.
        void (
          item.inbox
            ? deliverText(host, item.paneId, item.text, item.inbox, item.full).then((result) => {
                // Queued while suspended: the request reached the session now, and its clock starts now.
                const request =
                  item.suspended && item.inbox?.kind === "ask" && result === "given"
                    ? openRequests.get(item.inbox.id)
                    : undefined
                if (request) {
                  request.at = request.deliveredAt = Date.now()
                  saveRequests()
                }
                return result === "held"
              })
            : typeLineOutcome(session, item.text, { mail: true }).then(
                (outcome) => deliveryResult(outcome, running.get(item.paneId) === session) === "held",
              )
        )
          .then((again) => {
            if (!again) return
            heldLines.push(item)
            if (item.suspended) saveSuspendedMail()
          })
          .finally(() => {
            if (typingId) heldBeingTyped.delete(typingId)
          })
      } else {
        if (!item.notice) noteMailHeld(item.paneId, item.inbox?.from)
        if (
          !item.told &&
          item.inbox?.from &&
          item.inbox.from !== item.paneId &&
          (lineBegun(item.paneId) || heldByQuestion(item.paneId))
        ) {
          // Replies and updates too, not only what went to the inbox: the
          // sender is told at once, and once, why this is not arriving.
          item.told = true
          const byMenu = !lineBegun(item.paneId)
          if (byMenu) noteHeldByMenu(item.paneId)
          if (running.has(item.inbox.from)) {
            const reader = mailPanes().find((pane) => pane.id === item.paneId)
            const text = byMenu ? formatHeldByMenu(item.inbox, reader) : formatHeld(item.inbox, reader)
            heldLines.push({ paneId: item.inbox.from, text, told: true, notice: true, at: Date.now() })
          }
        }
      }
    }

    mailLanes.start(mailQueue)
    persistMail()
    expireOutputClaims(Date.now())
  }

  /*
   * Minimised (P1-C1): the messages above move on every round; what follows —
   * activity, open requests and their reminders, the inbox — only keeps
   * watch, and runs once every `HIDDEN_WATCH_MS` until the window is back.
   */
  const watchMail = async (host: NonNullable<Awaited<ReturnType<typeof getHost>>>) => {
    if (!watchDue(pageHidden(), Date.now(), watchedAt)) return
    watchedAt = Date.now()
    await readActivities(host)
    const now = Date.now()
    const panes = mailPanes()
    await watchFolders(host, now)
    await readDecisions(host, now)
    for (const request of [...openRequests.values()]) {
      // A reply in its own lane may have closed it during the awaits of this loop: no reminder, and no stale state file.
      if (!openRequests.has(request.id)) continue
      /*
       * Still in the sender's hands: nothing was typed, so there is nothing to
       * re-ring, and a reminder now would only open a turn in the target
       * before the message — the live test saw that reminder pass for a
       * delivery. The clock in `settleHandoffs` is what happens next.
       */
      if (handoffs.has(request.id)) continue
      const state = stateOf(request, now)
      // A request whose answerer is gone will never be answered; the caller is told, not left waiting.
      if (state === "sessione chiusa") {
        const closed = wb().panes.find((pane) => pane.id === request.to)
        const title = closed?.title ?? request.to
        // A start that did not happen says why (review N2); a session that simply closed has no reason on record.
        const refusal = startRefusals.get(request.to)
        const why = earlyCloseReason(closed?.activity, closed?.lines)
        await settle(
          host,
          request.id,
          refusal
            ? `[ade-msg] errore: la sessione "${title}" non è ripartita (${refusal}) e la richiesta ${request.id} resta senza risposta`
            : `[ade-msg] errore: la sessione "${title}" si è chiusa${why ? ` (${why})` : ""} senza rispondere alla richiesta ${request.id}`,
        )
        continue
      }
      if (state === "forse bloccata" && !request.wedgeWarned) {
        request.wedgeWarned = true
        saveRequests()
        if (request.from && running.has(request.from)) {
          heldLines.push({
            paneId: request.from,
            text: formatWedged(
              request,
              panes.find((pane) => pane.id === request.to),
              now,
            ),
            notice: true,
            at: now,
          })
        }
        tellPane(request.to, t("pane.maybeStuck", request.id))
      }
      if (statesWritten.get(request.id) !== state) {
        statesWritten.set(request.id, state)
        /* "in corso" is what every request is; printing it tells the waiter nothing. Empty removes the file. */
        await host.mailboxState?.(request.id, state === "in corso" ? "" : state).catch(() => {})
      }
      const session = running.get(request.to)
      /*
       * The budget (D73): half-way and at the end, one line each, typed like
       * the reminders. Information for whoever works: it closes nothing and
       * leaves the reminders below as they were.
       */
      // Not over a line begun there, nor over a permission prompt (B1): not given either, so it comes on a later round.
      const timeNote = session ? timeNoteFor(request, now, targetOf(request)) : undefined
      if (session && timeNote) {
        // Counted now, so the next round does not queue it twice; given back if a draft stopped it.
        const before = request.timeNotes
        request.timeNotes = timeNote
        saveRequests()
        void typeLine(session, formatTimeNote(request, now, timeNote), { unlessBusy: true }).then((typed) => {
          if (typed || request.timeNotes !== timeNote) return
          request.timeNotes = before
          saveRequests()
        })
      }
      // Typed, and no turn began: the line is sitting in the input box. One more Enter sends it.
      if (session && !isTyping(records.typed.get(request.to)) && shouldRering(request, targetOf(request), now)) {
        void ringAgain(request, () => pressAgain(request.to, session), saveRequests).then((pressed) => {
          if (pressed) appendLine(request.to, t("note.resentRequest", request.id), "note", "ade")
        })
        continue
      }
      // Finished, gone quiet, and never replied: reminded, so the caller is not left to its timeout.
      if (session && shouldNudge(request, targetOf(request), now)) {
        // Counted now, so the next round does not queue it twice; given back if a draft stopped it.
        const before = { nudges: request.nudges, nudgedAt: request.nudgedAt }
        request.nudges = (request.nudges ?? 0) + 1
        request.nudgedAt = now
        saveRequests()
        void typeLine(
          session,
          formatNudge(
            request.id,
            panes.find((pane) => pane.id === request.from),
          ),
          { unlessBusy: true },
        ).then((typed) => {
          if (typed) return appendLine(request.to, t("note.nudged", request.id), "note", "ade")
          if (request.nudgedAt !== now) return
          request.nudges = before.nudges
          request.nudgedAt = before.nudgedAt
          saveRequests()
        })
      }
    }

    await followInbox(host, now)
    await flushPanelReplies(host)
    settleHandoffs(now)
    refreshMailWaiting()

    const table = requestsTable([...openRequests.values()], panes, (request) => stateOf(request, now), now, decisions)
    if (table !== publishedRequests) {
      publishedRequests = table
      await host.mailboxPublish?.(table, "requests").catch(() => {})
    }
  }

  /** Delivers one message; false leaves it queued for the next pass. */
  /**
   * A `send` or `ask` to a suspended session (P1-C6): queued among the held
   * lines, to be typed once the user resumes it, and the sender told at once.
   * An `ask` stays open, in the state "sessione sospesa"; a caller blocked in
   * `ade-msg ask` is woken with the same words instead of waiting it out.
   */
  const queueForSuspended = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    id: string,
    message: Extract<Message, { kind: "send" | "ask" }>,
    target: MailPane,
    sender: MailPane | undefined,
    receipt: string,
  ): Promise<true> => {
    const ask = message.kind === "ask"
    const targetPane = wb().panes.find((pane) => pane.id === target.id)
    const context = {
      ...(targetPane?.cwd ? { resultsDir: resultsDir(targetPane.cwd) } : {}),
      depth: depthOf(target.id, parentOf),
      maxDepth: maxDepth(),
      ...(ask && message.budget ? { budget: message.budget } : {}),
    }
    const line = ask ? formatRequest(id, message.text, sender, context) : formatDelivery(message, sender)
    const full = ask
      ? formatRequest(id, message.text, sender, { ...context, keepLines: true })
      : formatDelivery(message, sender, { keepLines: true })
    heldLines.push({
      paneId: target.id,
      text: line,
      full,
      inbox: { id, kind: ask ? "ask" : "send", from: message.from },
      suspended: true,
    })
    saveSuspendedMail()
    if (ask) {
      openRequests.set(id, {
        id,
        kind: "ask",
        from: message.from,
        to: target.id,
        at: Date.now(),
        brief: briefOf(message.text),
        via: "digitata",
        ...(message.budget ? { budget: message.budget } : {}),
      })
      saveRequests()
    }
    appendLine(
      target.id,
      t(ask ? "note.askFrom" : "note.messageFrom", sender?.title ?? t("note.someSession"), message.text),
      "note",
      "ade",
    )
    if (sender)
      appendLine(sender.id, t(ask ? "note.askTo" : "note.messageTo", target.title, message.text), "note", "ade")
    heldStates.delete(id)
    // Held before, for a turn that has ended since: its sender was answered then, and stopped listening.
    // Past its deadline the sender was told it hung: an «ok» now would overwrite that.
    if (!held.delete(id) && !mailLanes.abandoned(id)) await host.mailboxReceipt!(id, receipt).catch(() => {})
    if (ask) {
      await host
        .mailboxState?.(
          id,
          `${receipt.replace(/^ok: /, "")}; la richiesta ${id} resta aperta: la risposta arriva con ade-msg wait ${id}`,
          "update",
        )
        .catch(() => {})
      // Taken back if nobody woke on it (`--no-wait`): a later `ade-msg wait` waits for the answer, not for this.
      setTimeout(() => void host.mailboxResultReclaim?.(id, "update").catch(() => null), CLAIM_WINDOW_MS)
    }
    return true
  }

  const deliverOne = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    id: string,
    message: Message,
  ): Promise<boolean> => {
    // Past its deadline the sender was told it hung: an «ok» now would say the opposite to nobody.
    const answer = async (text: string) => {
      if (!mailLanes.abandoned(id)) await host.mailboxReceipt!(id, text).catch(() => {})
    }
    /*
     * An answer overtaking the delivery of its own request: left for the next round, when the request is booked.
     * The old single pass could not see this; only a request still on its way waits, not one held for a busy session.
     */
    if ("ref" in message && mailLanes.inFlight(message.ref)) return false
    const refusal = unverifiedSenderRefusal(message)
    if (refusal) {
      await answer(refusal)
      return true
    }
    const panes = mailPanes()
    const sender = panes.find((pane) => pane.id === message.from)

    /*
     * A message from verified voice never acts unattended (rilievo 20; V1-bis,
     * ALTO 8: every kind that writes or acts, not only `send`): the first pass
     * asks for a spoken yes and leaves it in the queue; the next pass either
     * carries it out or tells the waiting `ade-msg` it was refused. Without a
     * running voice there is nobody to ask, so it is refused rather than
     * carried out in silence.
     */
    const spoken = voiceConfirmationFor(message)
    if (spoken) {
      const decision = voiceSendDecisions.get(id)
      if (decision === "rejected") {
        voiceSendDecisions.delete(id)
        voiceSendRequested.delete(id)
        await answer("errore: invio annullato dall'utente")
        return true
      }
      if (decision === "unavailable") {
        voiceSendDecisions.delete(id)
        voiceSendRequested.delete(id)
        await answer("errore: invio rifiutato: la conferma vocale non è disponibile")
        return true
      }
      if (decision !== "approved") {
        if (!voiceSendRequested.has(id)) {
          voiceSendRequested.add(id)
          // Not awaited: this lasts as long as the question takes to speak, and the message waits in the queue for the answer anyway.
          void voiceEngine
            .requestSendConfirmation(id, spoken.to, spoken.text, spoken.lead)
            .catch(() => false)
            .then((asked) => {
              if (!asked) voiceSendDecisions.set(id, "unavailable")
            })
        }
        return false
      }
    }

    if (message.kind === "reply") {
      const request = openRequests.get(message.ref)
      /*
       * Every `ask` and `spawn` is booked here and stays until it is settled,
       * so an id that is not here is closed or was never made. The review
       * found the second reply to a request — the target answering both the
       * native copy and the typed repeat — accepted and overwriting the result
       * file in silence; now it is refused and the replier told.
       */
      if (!request) {
        await answer(
          `errore: la richiesta ${message.ref} non è aperta (già risposta, annullata o mai fatta): questa risposta non è stata consegnata`,
        )
        return true
      }
      if (request.to !== message.from) {
        await answer(`errore: la richiesta ${message.ref} non è stata fatta a questa sessione`)
        return true
      }
      if (!host.mailboxResult) {
        await answer("errore: questa versione di ADE non accetta risposte")
        return true
      }
      /*
       * The answer is the one certain witness of delivery: only a session
       * that has the request can answer it. A sender that forgot its
       * `ade-msg delivered` no longer costs the target a repeat (the live
       * test's scenario E).
       */
      const handoff = handoffs.get(message.ref)
      if (handoff && request && handoff.paneId === message.from) {
        handoff.acked = true
        settleHandoffs(Date.now())
      }
      if (!(await settle(host, message.ref, keptBody(message.text)))) {
        await answer(
          `errore: risposta non scritta, la richiesta ${message.ref} resta aperta: riprova ade-msg reply ${message.ref}`,
        )
        return true
      }
      const caller = request ? panes.find((pane) => pane.id === request.from) : undefined
      if (sender)
        appendLine(
          sender.id,
          caller ? t("note.replySentTo", caller.title, message.ref) : t("note.replySent", message.ref),
          "note",
          "ade",
        )
      if (caller)
        appendLine(caller.id, t("note.replyFrom", sender?.title ?? t("note.someSession"), message.text), "note", "ade")
      await answer(
        `ok: risposta consegnata${caller ? ` a "${caller.title}"` : ""}` +
          (request?.autoClose
            ? " — se non ha lavoro da integrare questa sessione ora si chiude"
            : " — la sessione resta aperta per i seguiti"),
      )
      if (request?.via === "nativa" && caller) {
        lateReplies.push({ ref: message.ref, callerId: caller.id, from: message.from, sender })
        return true
      }
      // Nobody claimed it: the caller stopped waiting, so it is typed in, the way a background subagent reports back.
      setTimeout(() => {
        void host.mailboxResultReclaim?.(message.ref).then((text) => {
          // Held until the caller's turn ends, like every other message.
          if (text && caller && running.has(caller.id)) {
            heldLines.push({
              paneId: caller.id,
              text: formatLateReply(message.ref, text, sender),
              inbox: { id: message.ref, kind: "reply", from: message.from },
            })
          }
        })
      }, CLAIM_WINDOW_MS)
      if (request?.autoClose) {
        setTimeout(() => {
          void closeTree(host, request.to, false).then((outcome) => {
            // A pane that should have closed and did not is said over the terminal; one that closed, only in the transcript.
            const say =
              "error" in outcome ? tellPane : (id: string, text: string) => appendLine(id, text, "note", "ade")
            const note =
              "error" in outcome
                ? t("note.keptOpen", outcome.error)
                : t("note.closedAfterReply", outcome.closed.join(", "))
            say(request.to, note)
            if (caller) say(caller.id, note)
          })
        }, AUTO_CLOSE_DELAY_MS)
      }
      return true
    }

    if (message.kind === "update") {
      const request = openRequests.get(message.ref)
      if (!request) {
        await answer(`errore: nessuna richiesta aperta con id ${message.ref}`)
        return true
      }
      if (request.to !== message.from) {
        await answer(`errore: la richiesta ${message.ref} non è stata fatta a questa sessione`)
        return true
      }
      request.update = { state: message.state, text: message.text, at: Date.now() }
      saveRequests()
      const caller = panes.find((pane) => pane.id === request.from)
      const line = formatUpdate(request.id, message.state, message.text, sender)
      await host.mailboxState?.(request.id, line, "update").catch(() => {})
      if (caller)
        appendLine(
          caller.id,
          t("note.updateFrom", sender?.title ?? t("note.someSession"), message.state, message.text),
          "note",
          "ade",
        )
      const elapsed = formatElapsed(request, Date.now())
      await answer(
        `ok: aggiornamento consegnato${caller ? ` a "${caller.title}"` : ""}; la richiesta resta aperta, aspetta la sua risposta${elapsed ? `; ${elapsed}` : ""}`,
      )
      // Nobody woke on it: typed into the caller, which is not waiting any more.
      setTimeout(() => {
        void host.mailboxResultReclaim?.(request.id, "update").then((text) => {
          if (text && caller && running.has(caller.id)) {
            heldLines.push({ paneId: caller.id, text, inbox: { id: request.id, kind: "update", from: message.from } })
          }
        })
      }, CLAIM_WINDOW_MS)
      return true
    }

    if (message.kind === "delivered") {
      const handoff = handoffs.get(message.ref)
      if (!handoff) {
        const closed = closedHandoffs.get(message.ref)
        // A `no` after the sender's own confirmation: the CLI said `success:true` and only then that the target held the message.
        // Typed after all, as if the `no` had come first (sessioni 2, live proof).
        if (!message.ok && lateNo(closed, Date.now()) === "retype" && closed?.handoff && message.from === closed.handoff.from) {
          const request = openRequests.get(closed.handoff.id)
          if (request) {
            delete request.acked
            saveRequests()
          }
          fallBackToTyping(closed.handoff, message.text.trim() || "il mittente ha segnalato che la consegna nativa non è riuscita")
          await answer(`ok: ADE digita ${message.ref} nella sessione, con la protezione della riga`)
          return true
        }
        await answer(
          closed?.how === "confermata"
            ? `ok: consegna ${message.ref} già confermata dal mittente${message.ok ? "" : "; troppo tardi per correggerla"}`
            : closed?.how === "digitata"
              ? `ok: consegna ${message.ref} già digitata da ADE${message.ok ? ": il destinatario può averla due volte" : ""}`
              : `errore: nessuna consegna nativa in attesa con id ${message.ref}`,
        )
        return true
      }
      if (!message.from || handoff.from !== message.from) {
        await answer("errore: solo chi ha ricevuto la consegna può confermarla")
        return true
      }
      if (message.ok) handoff.acked = true
      else handoff.failed = message.text.trim() || "SendMessage non riuscito"
      settleHandoffs(Date.now())
      await answer(
        message.ok
          ? `ok: consegna ${message.ref} confermata`
          : `ok: ADE digita ${message.ref} nella sessione, con la protezione della riga`,
      )
      return true
    }
    if (message.kind === "cancel") {
      const request = openRequests.get(message.ref)
      if (!request) {
        await answer(`errore: nessuna richiesta aperta con id ${message.ref}`)
        return true
      }
      if (!message.from || request.from !== message.from) {
        await answer("errore: puoi annullare solo le richieste fatte da questa sessione")
        return true
      }
      await settle(host, request.id, `[ade-msg] richiesta ${request.id} annullata`)
      // The session stays: it may have other work, and closing is `ade-msg close`'s decision.
      // Held, like every other note: typed at once it landed mid-turn or inside
      // the user's draft (review area 2). The round types it when the line is free.
      // Not to an agent that never got the task: the opening is dropped, and a stop order for work it never saw costs it a turn.
      if (running.has(request.to) && !openingWaiting(request.to))
        heldLines.push({ paneId: request.to, text: formatCancel(request.id, sender) })
      await answer(
        `ok: richiesta ${request.id} annullata; la sessione resta aperta (chiudila con ade-msg close se non serve più)`,
      )
      return true
    }

    if (message.kind === "kv") {
      // Its client may have printed «ADE non ha risposto» already: it would hold a lock it does not know about.
      if (message.op === "lock" && lockCameTooLate(id, Date.now())) {
        await answer(lateLockReceipt(message.key))
        return true
      }
      // A key that starts with `pc:` is one for the machine, whatever the project; the others are the sender's project's.
      const result = applyKvAcross(
        kvStore,
        { sender: sender?.project, ui: project()?.name },
        { op: message.op, key: message.key, value: message.text, ttl: message.ttl, force: message.force },
        sender ? { id: sender.id, title: sender.title } : undefined,
        Date.now(),
        (paneId) => running.has(paneId),
      )
      if (result.store !== kvStore) {
        kvStore = result.store
        saveKv()
      }
      await answer(result.reply)
      return true
    }

    if (message.kind === "whoowns") {
      const owner = await projectOfPane(host, message.from)
      if (!owner || owner.remote || !host.readTextFile) {
        await answer("errore: la bacheca del team si legge solo nei progetti locali")
        return true
      }
      for (const path of boardCandidates(owner.root)) {
        const text = await host
          .readTextFile(path)
          .then((read) => read.text)
          .catch(() => undefined)
        if (text === undefined) continue
        await answer(`ok\n${whoOwns(parseOwners(text), message.text)}`)
        return true
      }
      await answer(`errore: nessuna bacheca del team (${boardCandidates(owner.root).join(" o ")})`)
      return true
    }

    if (message.kind === "memory") {
      const owner = await projectOfPane(host, message.from)
      if (!owner || owner.remote) {
        await answer("errore: la memoria condivisa esiste solo per i progetti locali")
        return true
      }
      const path = `${owner.root}/.ade/memory.md`
      const current = host.readTextFile
        ? await host
            .readTextFile(path)
            .then((read) => read.text)
            .catch(() => "")
        : ""
      if (message.op === "show") {
        await answer(current.trim() ? `ok\n${current}` : `ok\n(memoria vuota: ${path})`)
        return true
      }
      if (!sender) {
        await answer("errore: scrivere in memoria richiede una sessione avviata da ADE")
        return true
      }
      const entry = memoryEntry(message.type, message.text, sender.title, new Date())
      if ("error" in entry) {
        await answer(`errore: ${entry.error}`)
        return true
      }
      const next = withMemoryEntry(current, entry.line)
      const failure = host.writeTextFile ? await host.writeTextFile(path, next) : "scrittura non disponibile"
      if (failure) {
        await answer(`errore: ${failure}`)
        return true
      }
      await excludeAdeResults(host, owner.root)
      appendLine(sender.id, t("note.memory", entry.line.trim()), "note", "ade")
      await answer(memoryAddReply(path, next.length))
      return true
    }

    /*
     * `ade-msg registro`: the one writer of the two registers (S75 point 5).
     * `registerWrite` checks, appends and reads back; here only the project,
     * the file and the host's I/O.
     */
    if (message.kind === "registro") {
      const owner = await projectOfPane(host, message.from)
      if (!owner || owner.remote || !host.readTextFile) {
        await answer("errore: i registri esistono solo per i progetti locali")
        return true
      }
      const path = message.register === "design" ? designPath(owner.root) : decisionsPath(owner.root)
      const read = async () => {
        try {
          return (await host.readTextFile!(path)).text
        } catch (error) {
          if (/not found|no such file|os error 2|impossibile trovare/i.test(String(error))) return ""
          throw error
        }
      }
      const reply = await registerWrite(
        {
          read,
          append: async (text) =>
            host.appendTextFile
              ? host.appendTextFile(path, text)
              : host.writeTextFile
                ? host.writeTextFile(path, `${await read()}${text}`)
                : "scrittura non disponibile",
          now: () => new Date(),
          sender: registerAuthor(sender?.title, message.from),
          // Verified by the token above: the answer goes back to this pane.
          fromPane: sender ? message.from : undefined,
          agent: wb().panes.find((pane) => pane.id === message.from)?.agent,
          remember: (k, at) => (sender ? askers.remember(path, k, at, message.from) : undefined),
        },
        message,
      )
      if (reply.startsWith("ok"))
        void (message.register === "design" ? designRegister.refresh() : decisionsRegister.refresh())
      // Which project's register, and whether it is the one the button shows (`withPlace`).
      const asked = message.from ? wb().panes.find((pane) => pane.id === message.from) : undefined
      const shown = project()
      await answer(
        withPlace(reply, message.register, {
          written: owner,
          ...(shown ? { shown } : {}),
          ...(asked ? { asked } : {}),
        }),
      )
      return true
    }

    /*
     * `ade-msg design proponi <cartella>` and `design attendi <k>`: a proposal
     * handed over as a folder, and the wait for the user's choice. Rust reads
     * and confines the folder to `.ade/design/<k>/` of the sender's project
     * (`media.rs`, `design_proposal`); the event goes through `registerWrite`
     * like any `registro`, so the same checks and the same `ok …` apply; the
     * wait is a request id the choice is written to (`design/waiters.ts`).
     */
    if (message.kind === "design-proponi" || message.kind === "design-attendi") {
      const pane = wb().panes.find((candidate) => candidate.id === message.from)
      if (!sender || !pane || isPanelPane(pane)) {
        await answer("errore: design proponi e attendi richiedono una sessione avviata da ADE")
        return true
      }
      const owner = await projectOfPane(host, message.from)
      if (!owner || owner.remote || !host.readTextFile) {
        await answer("errore: le proposte di design esistono solo per i progetti locali")
        return true
      }
      const path = designPath(owner.root)
      const readRegister = async () => {
        try {
          return (await host.readTextFile!(path)).text
        } catch (error) {
          if (/not found|no such file|os error 2|impossibile trovare/i.test(String(error))) return ""
          throw error
        }
      }
      const proposals = async () => foldProposals(parseDesignLog(await readRegister()).events).proposals
      const waitFor = (k: string, folder: string, timeout: number) =>
        saveDesignWaiters(
          addDesignWaiter(
            pruneDesignWaiters(designWaiters(), Date.now()),
            designWaiterFor({ id, path, k, from: message.from, folder }, timeout, Date.now()),
          ),
        )

      if (message.kind === "design-attendi") {
        let found: DesignProposal | undefined
        try {
          found = (await proposals()).find((proposal) => proposal.k === message.key)
        } catch (error) {
          await answer(`errore: il registro design non si legge: ${error instanceof Error ? error.message : String(error)}`)
          return true
        }
        if (!found) {
          await answer(`errore: nessuna proposta ${message.key} nel registro design del progetto ${owner.name}`)
          return true
        }
        const folder = `${owner.root}/.ade/design/${found.k}`
        waitFor(found.k, folder, message.timeout)
        // Chosen already: written now, and the typed line, if still queued, waits for this claim like any other.
        // Only an answer given in ADE is printed as the user's choice: one written into the register is not one.
        if (found.answer && answeredInAde(found, path, answers.has)) {
          answerDesignWaiters(path, found)
          await answer(`ok: ${found.k} ha già una scelta (progetto ${owner.name})`)
        } else if (found.answer)
          await answer(
            `ok: in attesa della scelta su ${found.k} (progetto ${owner.name}); la risposta nel registro non viene da una scelta in ADE e non conta`,
          )
        else await answer(`ok: in attesa della scelta su ${found.k} (progetto ${owner.name})`)
        return true
      }

      if (!host.designProposal) {
        await answer("errore: questa versione di ADE non legge le proposte")
        return true
      }
      const cwd = message.cwd || activityOf.get(pane.id)?.cwd || pane.cwd || owner.root
      let read: Awaited<ReturnType<NonNullable<typeof host.designProposal>>>
      try {
        read = await host.designProposal(message.folder, cwd, owner.root)
      } catch (err) {
        await answer(`errore: ${typeof err === "string" ? err : err instanceof Error ? err.message : String(err)}`)
        return true
      }
      let event: ReturnType<typeof proposalEvent>
      try {
        event = proposalEvent(read, { proposals: await proposals() })
      } catch (error) {
        await answer(`errore: il registro design non si legge: ${error instanceof Error ? error.message : String(error)}`)
        return true
      }
      if ("error" in event) {
        await answer(`errore: ${event.error}`)
        return true
      }
      const reply = await registerWrite(
        {
          read: readRegister,
          append: async (text) =>
            host.appendTextFile
              ? host.appendTextFile(path, text)
              : host.writeTextFile
                ? host.writeTextFile(path, `${await readRegister()}${text}`)
                : "scrittura non disponibile",
          now: () => new Date(),
          sender: registerAuthor(sender.title, message.from),
          fromPane: message.from,
          agent: pane.agent,
          remember: (k, at) => askers.remember(path, k, at, message.from),
        },
        { register: "design", op: event.op, text: event.text },
      )
      if (reply.startsWith("ok")) {
        void designRegister.refresh()
        if (message.wait) waitFor(read.k, read.folder, message.timeout)
      }
      const shown = project()
      await answer(withPlace(reply, "design", { written: owner, ...(shown ? { shown } : {}), asked: pane }))
      return true
    }

    if (message.kind === "spawn") {
      const asked = resolveAgent(SPAWNABLE, message.agent)
      if ("error" in asked) {
        await answer(`errore: ${asked.error}`)
        return true
      }
      /*
       * The quota router may send it to another agent (S9, `provider-pick.ts`).
       * Not for a fork, whose conversation belongs to its CLI, nor when the
       * caller chose a model; an answer ADE cannot start is ignored.
       */
      let agent = asked
      let rerouted: string | undefined
      let quotaNote: string | undefined
      if (mayReroute(message)) {
        const picked = await pickProvider({ agent: asked.id, from: message.from })
        const other = picked.agent !== asked.id ? resolveAgent(SPAWNABLE, picked.agent) : undefined
        if (other && !("error" in other)) {
          agent = other
          rerouted = `${asked.id} -> ${other.id}${picked.reason ? `: ${picked.reason}` : ""}`
        } else if (picked.reason) {
          // Started as asked, but the caller is told why that may not get far.
          quotaNote = picked.reason
        }
      }
      /*
       * A fork starts from the sender's own conversation: same CLI, same model,
       * same directory — the three things the prompt cache and the CLI's own
       * lookup of the conversation depend on.
       */
      let fork: { args: string[]; resumeId?: string } | undefined
      if (message.fork) {
        const parent = wb().panes.find((pane) => pane.id === message.from)
        const parentAgent = parent?.agent ?? parent?.model
        const refusal = !parent
          ? "--fork richiede una sessione avviata da ADE"
          : parentAgent !== agent.id
            ? `--fork parte dalla tua conversazione, quindi l'agente deve essere il tuo (${parentAgent})`
            : message.model
              ? "--fork usa il tuo modello: toglilo --model, un modello diverso non riusa la cache"
              : message.worktree
                ? "--fork e --worktree insieme non sono supportati: la conversazione è legata alla cartella"
                : parent.cwd && isRemoteRoot(parent.cwd)
                  ? "--fork non è disponibile negli ambienti remoti"
                  : undefined
        if (refusal) {
          await answer(`errore: ${refusal}`)
          return true
        }
        const planned = planFork(agent.id, parent!.resumeId)
        if ("error" in planned) {
          await answer(`errore: ${planned.error}`)
          return true
        }
        fork = planned
      }
      const open = [...spawnedBy.keys()].filter((paneId) => wb().panes.some((pane) => pane.id === paneId))
      const overLimit = spawnLimitRefusal(open.length, maxSpawned())
      if (overLimit) {
        await answer(overLimit)
        return true
      }
      // Depth: the user's own sessions are level 0, and each spawn goes one down.
      const depth = message.from ? depthOf(message.from, parentOf) + 1 : 1
      const tooDeep = spawnDepthRefusal(depth, maxDepth())
      if (tooDeep) {
        await answer(tooDeep)
        return true
      }

      let name: string | undefined
      if (message.name !== undefined) {
        const checked = checkName(message.name)
        if ("error" in checked) {
          await answer(`errore: ${checked.error}`)
          return true
        }
        if (
          nameTaken(
            panes.map((pane) => pane.title),
            checked.name,
          )
        ) {
          await answer(
            `errore: esiste già una sessione "${checked.name}": scegli un altro nome, o mandale una richiesta con ade-msg ask`,
          )
          return true
        }
        name = checked.name
      }

      /*
       * Model and effort per task (S28): what the caller says, else what the
       * dispatch profile names for this agent. Both are printed in the receipt,
       * and an agent that cannot take one is refused rather than started at
       * its default.
       */
      let profileModel: string | undefined
      let profileEffort: string | undefined
      let profileWhy: string | undefined
      if (message.profile) {
        const board = message.from ? await projectOfPane(host, message.from) : project()
        let json: string | undefined
        for (const path of board && !board.remote && host.readTextFile ? boardCandidates(board.root) : []) {
          const dispatchPath = `${path.replace(/[\\/][^\\/]+$/, "")}/dispatch.json`
          json = await host.readTextFile!(dispatchPath)
            .then((read) => read.text)
            .catch(() => undefined)
          if (json !== undefined) break
        }
        if (json === undefined) {
          await answer("errore: --profile legge dispatch.json accanto a TEAM.md della bacheca, e non c'è")
          return true
        }
        const choice = dispatchChoice(json, message.profile, agent.id)
        if ("error" in choice) {
          await answer(`errore: ${choice.error}`)
          return true
        }
        profileModel = choice.model
        profileEffort = choice.effort
        profileWhy = choice.why
      }
      const model = message.model ?? (fork ? undefined : profileModel)
      const effort = message.effort ?? profileEffort

      // A fork keeps the parent's model choice: a different model is a different cache.
      const spawnArgs: string[] = fork
        ? [...(wb().panes.find((pane) => pane.id === message.from)?.spawnArgs ?? [])]
        : []
      if (model) {
        const version = agent.id === "opencode" ? await opencodeVersion(host) : undefined
        const chosen = modelArgs(agent.id, model, version)
        if ("error" in chosen) {
          await answer(`errore: ${chosen.error}`)
          return true
        }
        spawnArgs.push(...chosen)
      }
      if (effort) {
        const chosen = effortArgs(agent.id, effort, model ?? modelIn(spawnArgs))
        if ("error" in chosen) {
          await answer(`errore: ${chosen.error}`)
          return true
        }
        spawnArgs.splice(0, spawnArgs.length, ...withoutEffort(spawnArgs), ...chosen)
      }

      // A subagent works in its caller's project, whichever one is open in ADE.
      const owner = sender?.project || project()?.name
      const ownerProject = message.from ? await projectOfPane(host, message.from) : project()
      const root = ownerProject?.root
      let worktree: { path: string; branch: string } | undefined
      let worktreeBase = ""
      if (message.worktree) {
        if (!root || !host.run) {
          await answer("errore: nessun progetto in cui creare la worktree")
          return true
        }
        const plan = worktreePlan(root, slugify(name ?? `${agent.id}-${id.slice(-8)}`))
        /*
         * From the base asked for, else from the branch the caller is working
         * on: a spawn from a session in `feat/ade` works on `feat/ade`, not on
         * whatever the project's main checkout happens to have out (S24).
         */
        const callerBranch = wb().panes.find((pane) => pane.id === message.from)?.tree?.branch
        const base = message.base ?? (callerBranch && callerBranch !== "HEAD" ? callerBranch : undefined)
        if (base !== undefined && !isBaseRef(base)) {
          await answer(`errore: base non valida: ${base}`)
          return true
        }
        // Never inside another checkout: its git would see the new worktree as untracked files.
        // The folder itself when it exists, and the one holding it, which always does.
        let outer = ""
        for (const dir of [plan.container, plan.container.replace(/[\\/][^\\/]+$/, "")]) {
          const found = await host.run("git", ["rev-parse", "--show-toplevel"], dir).catch(() => undefined)
          if (found?.code === 0 && found.stdout.trim()) {
            outer = found.stdout.trim()
            break
          }
        }
        if (outer) {
          await answer(`errore: ${plan.container} è dentro il repository ${outer}: la worktree ci finirebbe dentro`)
          return true
        }
        const added = await host.run("git", worktreeAddArgs(plan, base), root)
        if (added.code !== 0) {
          await answer(
            `errore: worktree non creata (${(added.stderr || added.stdout).trim().split(/\r?\n/)[0] || "git ha rifiutato"})`,
          )
          return true
        }
        worktree = { path: plan.path, branch: plan.branch }
        worktreeBase = base ?? "HEAD del progetto"
        spawnArgs.push(...worktreeArgs(agent.id, plan.path))
      }
      if (root) await excludeAdeResults(host, root)

      const title = name ?? `${agentLabel(agent.id)} ← ${sender?.title ?? "ade-msg"}: ${briefOf(message.text, 48)}`
      const index = (ownerProject ? wb().panes.filter((pane) => belongsTo(pane, ownerProject)) : wb().panes).length + 1
      const task = formatRequest(id, message.text, sender, {
        ...(worktree ? { worktree } : {}),
        ...(worktree || root ? { resultsDir: resultsDir(worktree?.path ?? root!) } : {}),
        depth,
        maxDepth: maxDepth(),
        ...(message.budget ? { budget: message.budget } : {}),
      })
      const created = addAgent(
        {
          agentId: agent.id,
          count: 1,
          task,
          title,
          workspaceId: owner,
          ...(root ? { projectRoot: root } : {}),
          ...(worktree ? { worktree } : {}),
          spawnArgs,
          ...(fork ? { fork } : {}),
        },
        { index, agentId: agent.id, role: "agent" },
      )
      openRequests.set(id, {
        id,
        kind: "spawn",
        from: message.from,
        to: created.id,
        at: Date.now(),
        brief: briefOf(message.text),
        ...(message.autoClose ? { autoClose: true } : {}),
        ...(message.budget ? { budget: message.budget } : {}),
      })
      saveRequests()
      if (message.from) {
        spawnedBy.set(created.id, message.from)
        saveSpawned()
      }
      if (sender) appendLine(sender.id, t("note.subagent", created.title), "note", "ade")
      /*
       * The receipt waits for the start (a few seconds at most): a program that is not there, a key the host refused or a
       * folder gone is said to the sender, who would otherwise wait on a session that never began (live test, item 4).
       */
      const outcome = await spawnOutcome(created.started, () => startRefusals.get(created.id))
      if (outcome.kind === "failed") {
        /*
         * Nobody will answer it, so it is settled with the truth: a waiter that has gone past its 10 s hears the refusal
         * as the result, and the receipt carries the same text (review B5: a bare delete left that waiter with nothing).
         * The pane stays with its «Riprova».
         */
        const failed = formatSpawnFailed(created.title, created.id, outcome.reason)
        await settle(host, id, `[ade-msg] ${failed}`)
        await answer(failed)
        return true
      }
      await answer(
        `ok: avviata la sessione "${created.title}" (${agent.id}, id ${created.id}, livello ${depth})` +
          (worktree ? ` nella worktree ${worktree.path} sul branch ${worktree.branch} (da ${worktreeBase})` : "") +
          (fork ? " come fork della tua conversazione" : "") +
          (model || effort ? `; modello ${model ?? "predefinito"}, effort ${effort ?? "predefinito"}` : "") +
          (message.profile ? ` (profilo ${message.profile}${profileWhy ? `: ${briefOf(profileWhy, 80)}` : ""})` : "") +
          (rerouted ? `; instradata ${rerouted}` : "") +
          (quotaNote ? `; attenzione: ${quotaNote}` : ""),
      )
      return true
    }

    /*
     * `ade-msg design <file>`: a page the session wrote in its `.ade/design/`,
     * shown in a web pane beside it. It names no session, so it is handled
     * before one is resolved. Rust checks the file (`media.rs`,
     * `design_sheet`); the same file again reloads the pane that shows it.
     */
    if (message.kind === "design") {
      const from = message.from ? wb().panes.find((pane) => pane.id === message.from) : undefined
      if (!from || isPanelPane(from) || !running.has(from.id)) {
        await answer("errore: design richiede una sessione avviata da ADE")
        return true
      }
      const cwd = activityOf.get(from.id)?.cwd || from.cwd || from.projectRoot
      if (!cwd || !host.designSheetPath) {
        await answer("errore: non so in che cartella lavori, e il foglio va cercato lì")
        return true
      }
      let file: string
      try {
        file = await host.designSheetPath(message.path, cwd)
      } catch (err) {
        await answer(`errore: ${typeof err === "string" ? err : err instanceof Error ? err.message : String(err)}`)
        return true
      }
      const shown = sheetPaneFor(wb().panes, file)
      // The same sheet sent again without --title keeps the one it was given.
      const title = sheetTitle(message.title) ?? shown?.designSheet?.title
      const sheet: PaneSheet = { file, from: from.id, ...(title ? { title } : {}) }
      if (shown) {
        setWb((w) => updatePane(w, shown.id, { designSheet: sheet, title: sheetLabel(sheet) }))
        browserControllers.get(shown.id)?.reload()
        await answer(`ok: ricaricato il foglio già aperto: ${sheetLabel(sheet)}`)
        return true
      }
      openOwnedBrowser(sheetUrl(file), { id: from.id, title: from.title }, false, sheet)
      await answer(`ok: aperto accanto a te: ${sheetLabel(sheet)}`)
      return true
    }

    const target = resolveTarget(panes, message.to, message.from)
    if ("error" in target) {
      await answer(`errore: ${target.error}`)
      return true
    }
    // A shell would run the line as a command: refused before anything is typed or booked.
    const forShell = shellRefusal(message.kind, target.pane)
    if (forShell) {
      await answer(forShell)
      return true
    }
    // Nothing wakes a suspended session: a restart is refused, and mail is queued below.
    const toSuspended = isSuspendedPane(target.pane.id) ? suspendedDelivery(message.kind, target.pane.title) : undefined
    if (toSuspended && !toSuspended.queue) {
      await answer(toSuspended.refusal)
      return true
    }

    if (message.kind === "interrupt") {
      if (!message.from) {
        await answer("errore: interrupt si usa solo da una sessione ADE")
        return true
      }
      const session = running.get(target.pane.id)
      if (!session) {
        await answer(`errore: la sessione "${target.pane.title}" non è attiva`)
        return true
      }
      const pane = wb().panes.find((candidate) => candidate.id === target.pane.id)
      const agentId = pane?.agent ?? pane?.model
      /*
       * A ragu TUI whose plugin is reporting is asked to abort its own session: no key, so a queued message of 0.2.11 stays
       * queued. «Reporting» is an activity read of this spawn: without one the plugin is not there (or is older than
       * the reports), and the request would only wait its 2.5 s for nothing.
       */
      const nonce = paneNonces.get(target.pane.id)
      const host = await getHost()
      const pluginReady = Boolean(
        agentId === "ragu" && nonce && host?.requestAgentInterrupt && hooked(target.pane.id) && activityOf.has(target.pane.id),
      )
      const plan = interruptPlan(agentId, pluginReady)
      if ("refusal" in plan) {
        await answer(plan.refusal)
        return true
      }
      const via = await performInterrupt(plan, {
        ...(plan.plugin && nonce && host?.requestAgentInterrupt ? { ask: () => host.requestAgentInterrupt!(nonce) } : {}),
        type: (keys) => session.write(keys),
        wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
        // The session may have gone while the gap ran: nothing is written to a closed one.
        alive: () => running.get(target.pane.id) === session,
      })
      interrupted(target.pane.id)
      // The TUI drops whatever was in the line with the work: so does the count.
      records.typed.forget(target.pane.id)
      tellPane(target.pane.id, t("note.interruptedBy", sender?.title ?? t("note.someSession")))
      // The plugin's abort has been answered, and its idle written before that: there is nothing to wait for.
      if (via === "plugin") {
        await answer(interruptAnswer(target.pane.title, agentId, "plugin"))
        return true
      }
      // The point is to stop the work, not the session: say which happened.
      await new Promise((resolve) => setTimeout(resolve, 2000))
      /*
       * Without turn hooks silence is the only end of a turn, and a TUI that keeps repainting after the Esc has none:
       * the pane stayed `working` and the interrupt changed nothing. The interrupt is the word that the work is over
       * (an explicit request, unlike an Esc the user types, which may only close a menu): idle now, and what the
       * pane prints next is not a new turn until something with evidence starts one (`OUTPUT_CLAIM_MAX_MS`).
       */
      if (!hooked(target.pane.id) && running.get(target.pane.id) === session) {
        claims.quarantine(target.pane.id)
        forgetQuiet(target.pane.id)
        if (wb().panes.find((candidate) => candidate.id === target.pane.id)?.status === "working")
          setWb((w) => updatePane(w, target.pane.id, { status: "idle", activity: "ready" }))
      }
      await answer(
        running.get(target.pane.id) === session
          ? interruptAnswer(target.pane.title, agentId, "keys")
          : `attenzione: "${target.pane.title}" si è chiusa dopo l'interruzione`,
      )
      return true
    }

    if (message.kind === "relaunch") {
      const refusal = relaunchRefusal(message, target.pane, spawnedBy.get(target.pane.id))
      if (refusal) {
        await answer(refusal)
        return true
      }
      const pane = wb().panes.find((candidate) => candidate.id === target.pane.id)
      if (!pane) {
        await answer(`errore: la sessione "${target.pane.title}" non esiste più`)
        return true
      }
      const agentId = pane.agent ?? pane.model
      let spawnArgs = pane.spawnArgs ?? []
      if (message.model) {
        const version = agentId === "opencode" ? await opencodeVersion(host) : undefined
        const chosen = modelArgs(agentId, message.model, version)
        if ("error" in chosen) {
          await answer(`errore: ${chosen.error}`)
          return true
        }
        spawnArgs = [...withoutModel(spawnArgs), ...chosen]
      }
      if (message.effort) {
        const chosen = effortArgs(agentId, message.effort, message.model ?? modelIn(spawnArgs))
        if ("error" in chosen) {
          await answer(`errore: ${chosen.error}`)
          return true
        }
        spawnArgs = [...withoutEffort(spawnArgs), ...chosen]
      }
      /*
       * Same pane, same worktree, same place in the tree. The old process goes
       * first; its exit is ignored because `running` already holds nothing for
       * the pane, and then the new spawn's.
       */
      const old = running.get(pane.id)
      /*
       * Marked before the old process goes: a pane being relaunched is not a closed one, and its open requests stay
       * open (live test, F1). Taken off when the new start is over, so one that fails closes them with the truth.
       */
      const relaunch = running.beginRelaunch(pane.id)
      running.delete(pane.id)
      // What the user typed went with the old process: a count left from it would hold every message for a line that is gone (review B6).
      records.typed.forget(pane.id)
      touchRunning()
      void closeSuspendedTree(old)
      setWb((w) => updatePane(w, pane.id, { spawnArgs, ...(message.fresh ? { resumeId: undefined } : {}) }))
      if (message.fresh) {
        for (const request of [...openRequests.values()]) {
          // Read again: a reply in its own lane may have closed it during the awaits of this loop.
          if (request.to === pane.id && openRequests.has(request.id)) {
            await settle(
              host,
              request.id,
              `[ade-msg] richiesta ${request.id} interrotta: la sessione "${pane.title}" è stata riavviata da zero`,
            )
          }
        }
        void startProcess(pane.id, agentId, "").finally(() => running.endRelaunch(pane.id, relaunch))
      } else {
        const updated = wb().panes.find((candidate) => candidate.id === pane.id)
        if (updated) void reopen(updated).finally(() => running.endRelaunch(pane.id, relaunch))
        else running.endRelaunch(pane.id, relaunch)
      }
      tellPane(
        pane.id,
        t(
          message.fresh ? "note.restartedFresh" : "note.restarted",
          sender?.title ?? t("note.someSession"),
          message.model ?? "",
        ),
      )
      // The note is typed once the new process is up, like any held line; given up after a minute.
      const noteText = `[Nota di ripresa da ${sender?.title ?? "una sessione"}]: ${message.note.trim()}`
      const waitStart = Date.now()
      const waitForRestart = setInterval(() => {
        const up = running.get(pane.id)
        if (up && up !== old) {
          clearInterval(waitForRestart)
          heldLines.push({ paneId: pane.id, text: noteText, inbox: { id: id, kind: "send", from: message.from } })
        } else if (Date.now() - waitStart > 60_000) clearInterval(waitForRestart)
      }, 1000)
      await answer(
        `ok: riavviata "${pane.title}"${message.model ? ` con ${message.model}` : ""}${message.effort ? `, effort ${message.effort}` : ""}` +
          (message.fresh
            ? " da zero con la tua nota: se serve il compito intero mandalo con ade-msg ask"
            : " con la tua nota; riprende la sua conversazione e le richieste aperte restano valide"),
      )
      return true
    }

    if (message.kind === "close") {
      if (!message.from || spawnedBy.get(target.pane.id) !== message.from) {
        await answer(
          `errore: puoi chiudere solo le sessioni avviate da questa sessione con spawn ("${target.pane.title}" non lo è)`,
        )
        return true
      }
      const outcome = await closeTree(host, target.pane.id, message.force)
      if ("error" in outcome) {
        await answer(`errore: ${outcome.error}`)
        return true
      }
      await answer(
        `ok: chiuse ${outcome.closed.map((title) => `"${title}"`).join(", ")}` +
          (outcome.kept.length ? `; worktree lasciate su disco: ${outcome.kept.join(", ")}` : "") +
          (outcome.asking.length
            ? `; aperte in attesa dell'utente (file non salvato, può tenerle): ${outcome.asking.map((title) => `"${title}"`).join(", ")}`
            : ""),
      )
      return true
    }

    if (message.kind === "ask" && message.effort) {
      await answer(
        "errore: l'effort di una sessione aperta non si cambia con ask: usa spawn --effort, oppure relaunch --effort --note",
      )
      return true
    }
    if (message.kind === "ask" && target.pane.id === message.from) {
      await answer("errore: una sessione non può fare una richiesta a se stessa")
      return true
    }
    // Before the route: a suspended Claude session has no pipe, and `SendMessage` to it fails with ENOINBOX.
    if (toSuspended?.queue && (message.kind === "send" || message.kind === "ask")) {
      return queueForSuspended(host, id, message, target.pane, sender, toSuspended.receipt)
    }
    const session = running.get(target.pane.id)
    // Read back from the saved queue before its session was started again: it waits for the process, not for ever.
    if (!session && waitsForRestore({ replayed: replayedMail.has(id), paneExists: paneExists(target.pane.id), sinceBoot: Date.now() - loadedAt }))
      return false
    // Between the old process and the new one of a relaunch: not a closed pane, so what was held for it waits (review B4).
    if (
      !session &&
      (running.relaunching(target.pane.id) ||
        waitsForStart({
          paneExists: paneExists(target.pane.id),
          reopening: reopening.busy(target.pane.id),
          sinceStart: Date.now() - (reopening.startedAt(target.pane.id) ?? Date.now()),
          plannedAtBoot: restorePlanned.has(target.pane.id),
          sinceBoot: Date.now() - loadedAt,
        }))
    ) {
      // Fresh mail too: the sender hears now, and `held` makes the branch below tell the truth if the start then fails (re-review B8).
      if (!held.has(id)) {
        held.add(id)
        await answer(`ok: in coda, "${target.pane.title}" sta ripartendo: arriva appena è su`)
      }
      return false
    }
    if (!session) {
      // Its sender stopped reading receipts when it was held: an ask is answered where the caller waits.
      if (held.delete(id)) {
        if (message.kind === "ask")
          await settle(
            host,
            id,
            `[ade-msg] errore: la sessione "${target.pane.title}" si è chiusa prima di ricevere la richiesta ${id}`,
          )
        // A held `send` was answered «in coda» and its sender went away: it hears of the loss here, never in silence.
        else if (message.kind === "send")
          tellSender(
            message.from,
            `[ade-msg] errore: la sessione "${target.pane.title}" si è chiusa prima di ricevere il messaggio ${id}: non è stato consegnato`,
          )
        return true
      }
      await answer(`errore: la sessione "${target.pane.title}" non è attiva`)
      return true
    }
    /*
     * Which way. Two Claude sessions talk over the CLI's own channel: the
     * caller sends, with `SendMessage`, the very line ADE would have typed,
     * and the message lands in the other's context without a keystroke —
     * between two tool calls if it is working, as a new turn if it is idle.
     * So nothing below about turns, permissions or half-written lines
     * applies to it. Every other pairing is typed, protected, as before,
     * and the reason is written where the user can read it.
     */
    const targetPane = wb().panes.find((pane) => pane.id === target.pane.id)
    const route = routeFor({
      senderAgent: sender?.agent,
      targetAgent: target.pane.agent,
      targetSessionId: targetPane?.resumeId,
      listed:
        sender?.agent === "claude-code" && target.pane.agent === "claude-code" && !message.via && !held.has(id)
          ? await listNativeSessions(host)
          : undefined,
      typedRequested: message.via === "typed",
      alreadyQueued: held.has(id),
      ...(sender ? { senderClass: paneClasses.get(sender.id) } : {}),
      targetClass: paneClasses.get(target.pane.id),
    })
    if (route.via === "nativa") {
      const nativeContext = {
        ...(targetPane?.cwd ? { resultsDir: resultsDir(targetPane.cwd) } : {}),
        depth: depthOf(target.pane.id, parentOf),
        maxDepth: maxDepth(),
        ...(message.kind === "ask" && message.budget ? { budget: message.budget } : {}),
      }
      const line =
        message.kind === "ask"
          ? formatRequest(id, message.text, sender, nativeContext)
          : formatDelivery(message, sender)
      const full =
        message.kind === "ask"
          ? formatRequest(id, message.text, sender, { ...nativeContext, keepLines: true })
          : formatDelivery(message, sender, { keepLines: true })
      if (message.kind === "ask") {
        const at = Date.now()
        openRequests.set(id, {
          id,
          kind: "ask",
          from: message.from,
          to: target.pane.id,
          at,
          deliveredAt: at,
          brief: briefOf(message.text),
          via: "nativa",
          ...(message.budget ? { budget: message.budget } : {}),
        })
        saveRequests()
      }
      const ask = message.kind === "ask"
      appendLine(
        target.pane.id,
        t(ask ? "note.askFrom" : "note.messageFrom", sender?.title ?? t("note.someSession"), message.text),
        "note",
        "ade",
      )
      appendLine(target.pane.id, t("note.viaNative", route.name), "note", "ade")
      if (sender) {
        appendLine(sender.id, t(ask ? "note.askTo" : "note.messageTo", target.pane.title, message.text), "note", "ade")
        appendLine(sender.id, t("note.viaNative", route.name), "note", "ade")
      }
      held.delete(id)
      handoffs.set(id, {
        paneId: target.pane.id,
        line,
        full,
        id,
        kind: ask ? "ask" : "send",
        from: message.from,
        at: Date.now(),
      })
      saveHandoffs()
      await answer(formatHandoff(route.name, id, line))
      return true
    }

    // A standing permission prompt reads the next Enter as its answer: the message waits for it to go.
    if (heldByQuestion(target.pane.id)) {
      // The «Held message» window of the CLI: its Enter picks «Deny», so the message waits, and the sender is told once why.
      const dialog = modeTracker.heldOpen(target.pane.id)
      if (!dialog) noteHeldByMenu(target.pane.id)
      if (!held.has(id)) {
        held.add(id)
        // Told now, and not «consegnato»: a menu's own Enter would have been ours (live test of 2026-11-02, FAIL 1).
        await answer(dialog ? formatHeldDialogReceipt(target.pane) : formatHeldMenuReceipt(target.pane))
      }
      if (message.kind === "ask" && heldStates.get(id) !== "attende un permesso") {
        heldStates.set(id, "attende un permesso")
        await host.mailboxState?.(id, "attende un permesso").catch(() => {})
      }
      return false
    }

    /*
     * In the background: a note or a request waits for the recipient's turn
     * to end instead of landing in the middle of its work (see `isFree`). The
     * sender is told at once, so it neither resends nor stops waiting.
     */
    // Read again after the await: the round's held lines may have started one for this pane in the meantime.
    if (!(await freeNow(host, target.pane.id, true)) || linesInFlight.has(target.pane.id)) {
      noteMailHeld(target.pane.id, message.from)
      // Not the line ADE is typing itself, the first task for one: it is in the box for a moment, and a turn comes after it.
      const byLine = waitsForLine(lineBegun(target.pane.id), linesInFlight.has(target.pane.id))
      if (!byLine && heldByLineNoted.delete(target.pane.id)) dropPaneNote(target.pane.id, t("note.mailHeldByLine"))
      const bySilence = !byLine && silentFor(target.pane.id) !== undefined
      /*
       * Said to the user too, once for as long as the line stands: the pane waits for the line and the user sees nothing
       * of why (review B6). The sender already has its receipt.
       */
      if (byLine && !heldByLineNoted.has(target.pane.id)) {
        heldByLineNoted.add(target.pane.id)
        tellPane(target.pane.id, t("note.mailHeldByLine"))
      }
      // A slow start is no news; past the opening's deadline it may be a program that never draws.
      if (bySilence && (silentFor(target.pane.id) ?? 0) >= OPENING_TIMEOUT_MS && !heldBySilenceNoted.has(target.pane.id)) {
        heldBySilenceNoted.add(target.pane.id)
        tellPane(target.pane.id, t("note.mailHeldBySilence"))
      }
      if (!held.has(id)) {
        held.add(id)
        await answer(
          byLine
            ? formatHeldReceipt(target.pane)
            : bySilence
              ? formatHeldSilentReceipt(target.pane)
              : `ok: in coda, arriva a "${target.pane.title}" quando finisce il turno`,
        )
      }
      /*
       * Whoever waits on `ade-msg wait` sees the reason as the request's
       * state, the moment it applies and the moment it stops: a line half
       * written in the other session is not the other session ignoring them.
       */
      if (message.kind === "ask") {
        const state = byLine ? HELD_BY_LINE : deliverNow.offered(target.pane.id) ? HELD_BY_SCREEN : ""
        if (heldStates.get(id) !== state) {
          heldStates.set(id, state)
          await host.mailboxState?.(id, state).catch(() => {})
        }
      }
      return false
    }
    heldStates.delete(id)
    if (heldByLineNoted.delete(target.pane.id)) {
      // The line has gone and the mail is on its way: the note about it leaves `notices` too (re-review N12).
      dropPaneNote(target.pane.id, t("note.mailHeldByLine"))
    }
    dropHeldByMenu(target.pane.id)
    dropHeldByDialog(target.pane.id)
    if (heldBySilenceNoted.delete(target.pane.id)) dropPaneNote(target.pane.id, t("note.mailHeldBySilence"))

    const targetDepth = depthOf(target.pane.id, parentOf)
    const context = {
      ...(targetPane?.cwd ? { resultsDir: resultsDir(targetPane.cwd) } : {}),
      depth: targetDepth,
      maxDepth: maxDepth(),
      ...(message.kind === "ask" && message.budget ? { budget: message.budget } : {}),
    }
    const line =
      message.kind === "ask" ? formatRequest(id, message.text, sender, context) : formatDelivery(message, sender)
    // The inbox copy, read and never typed, keeps the sender's line breaks.
    const stored =
      message.kind === "ask"
        ? formatRequest(id, message.text, sender, { ...context, keepLines: true })
        : formatDelivery(message, sender, { keepLines: true })
    const delivered = await deliverText(
      host,
      target.pane.id,
      line,
      { id, kind: message.kind === "ask" ? "ask" : "send", from: message.from },
      stored,
    )
    // The lane gave up on it meanwhile, and its sender has been told so: nothing here may reopen what that closed.
    if (mailLanes.abandoned(id)) return true
    // A prompt opened before the text: the message stays queued, as for a prompt seen above.
    if (delivered === "held") return false
    if (delivered === "closed") {
      // Suspended while this was on its way: queued like the rest of its mail.
      const late = isSuspendedPane(target.pane.id) ? suspendedDelivery(message.kind, target.pane.title) : undefined
      if (late?.queue && (message.kind === "send" || message.kind === "ask"))
        return queueForSuspended(host, id, message, target.pane, sender, late.receipt)
      await answer(`errore: la sessione "${target.pane.title}" si è chiusa durante la consegna`)
      return true
    }
    // The caller has written to a session that said it was blocked on it: that note is the answer it was waiting for.
    for (const request of updatesAnsweredBy(openRequests.values(), message, target.pane.id)) {
      delete request.update
      saveRequests()
    }
    if (message.kind === "ask") {
      const at = Date.now()
      openRequests.set(id, {
        id,
        kind: "ask",
        from: message.from,
        to: target.pane.id,
        at,
        deliveredAt: at,
        brief: briefOf(message.text),
        via: "digitata",
        ...(message.budget ? { budget: message.budget } : {}),
      })
      saveRequests()
    }
    const ask = message.kind === "ask"
    appendLine(
      target.pane.id,
      t(ask ? "note.askFrom" : "note.messageFrom", sender?.title ?? t("note.someSession"), message.text),
      "note",
      "ade",
    )
    // Typed: say so, and why the CLI's channel was not used, so a message that
    // went missing can be looked for where it actually went.
    appendLine(target.pane.id, t("note.viaTyped", route.reason), "note", "ade")
    if (sender && sender.id !== target.pane.id && running.has(sender.id))
      appendLine(sender.id, t("note.viaTyped", route.reason), "note", "ade")
    if (sender)
      appendLine(sender.id, t(ask ? "note.askTo" : "note.messageTo", target.pane.title, message.text), "note", "ade")
    // A held message's sender was answered when it was held, and has stopped listening since.
    if (held.delete(id)) return true
    await answer(`ok: consegnato a ${panes.indexOf(target.pane) + 1} "${target.pane.title}"`)
    return true
  }

  /*
   * New releases reach the bell by themselves: a published `ade-v*` release
   * on the fork is announced once, with a button that installs it. Desktop only,
   * since a browser tab of the dev server has no installed version to be behind.
   */
  /*
   * Kept so "Controlla aggiornamenti" asks the same watch the timer uses:
   * one place counts the calls, so a person pressing the command cannot
   * push the window past GitHub's hourly limit.
   */
  let updateWatch: UpdateWatch | undefined

  onMount(() => {
    if (!isTauriDesktop()) return
    const watch = createUpdateWatch({
      currentVersion: async () => (await import("@tauri-apps/api/app")).getVersion(),
      onUpdate: (update) => {
        setLatestUpdate(update)
        setNotices((list) =>
          addNotice(list, {
            kind: "info",
            text: t("update.available", update.version),
            href: update.url,
            at: Date.now(),
          }),
        )
      },
      /*
       * The tag GitHub last answered with and the release it stood for, kept
       * together across restarts: the first check after launch then usually
       * costs a 304, which is not charged to the hourly limit, and still knows
       * which release that 304 means.
       */
      memory: {
        read: () => {
          try {
            const saved = localStorage.getItem("ade.update.memory")
            if (!saved) return undefined
            const parsed = JSON.parse(saved) as UpdateMemory
            // A release URL from storage opens a page: same rule as a notice.
            if (parsed.update && !isReleasePage(parsed.update.url)) return { ...parsed, update: undefined }
            return parsed
          } catch {
            return undefined
          }
        },
        write: (memory) => {
          try {
            localStorage.setItem("ade.update.memory", JSON.stringify(memory))
          } catch {
            /* A profile without storage still checks; it just pays for the list. */
          }
        },
      },
      // A window nobody is looking at does not poll: see `watch.ts`.
      isVisible: () => typeof document === "undefined" || document.visibilityState === "visible",
      /*
       * Coming back to ADE is the moment to look: the release may have been
       * published while the window sat behind something else. `focus` and
       * `visibilitychange` both fire here — the check's own spacing decides
       * whether either of them costs a call.
       */
      onForeground: (run) => {
        const onVisible = () => {
          if (document.visibilityState === "visible") run()
        }
        window.addEventListener("focus", run)
        document.addEventListener("visibilitychange", onVisible)
        return () => {
          window.removeEventListener("focus", run)
          document.removeEventListener("visibilitychange", onVisible)
        }
      },
    })
    updateWatch = watch
    watch.start()
    onCleanup(() => {
      watch.stop()
      updateWatch = undefined
    })
  })

  const [checkingUpdate, setCheckingUpdate] = createSignal(false)

  /** "Controlla aggiornamenti": the bell answers even when there is nothing new. */
  const checkForUpdates = async () => {
    if (checkingUpdate()) return
    if (!updateWatch) {
      setNotices((list) => addNotice(list, { kind: "info", text: t("update.desktopOnly"), at: Date.now() }))
      return
    }
    setCheckingUpdate(true)
    try {
      const result = await updateWatch.check({ force: true })
      /*
       * The release already has its line in the bell. Repeating it would be
       * two identical rows; saying nothing would look like the command did
       * nothing. So it says which one it found.
       */
      if (
        result.status === "update" &&
        result.update &&
        notices().some((notice) => notice.href === result.update?.url)
      ) {
        setNotices((list) =>
          addNotice(list, {
            kind: "info",
            text: t("update.alreadyShown", result.update?.version ?? ""),
            at: Date.now(),
          }),
        )
        return
      }
      const message = checkMessage(result)
      setNotices((list) =>
        addNotice(list, {
          kind: message.kind,
          text: message.text,
          ...(message.href ? { href: message.href } : {}),
          at: Date.now(),
        }),
      )
    } finally {
      setCheckingUpdate(false)
    }
  }

  const openNoticeLink = async (href: string) => {
    if (!isReleasePage(href)) return
    try {
      const { invoke } = await import("@tauri-apps/api/core")
      await invoke("ade_open_release", { url: href })
    } catch (error) {
      report(t("update.openFailed", errorMessage(error)))
    }
  }

  /*
   * A release notice installs the release: download, install, restart, all
   * inside ADE. The restart stops every running agent; the workspace is
   * written first, and not left to the autosave's debounce, because the
   * installer ends this process without a `pagehide` — and that saved state is
   * what brings the sessions back, resumed by conversation id, on the next
   * start. Asked first when there is something running. A platform the manifest does not cover (a .deb
   * or .rpm install, Linux on ARM) or a failed download falls back to the
   * release page, so the notice is never a dead end.
   */
  const [updating, setUpdating] = createSignal(false)
  /** The download is done and the install is on its way: the mail has stopped. */
  const [installingUpdate, setInstallingUpdate] = createSignal(false)
  /*
   * How far the download is, from the Rust side: the only sign of life ADE
   * gives between «Aggiorna e riavvia» and the window closing, so it must be
   * there for every megabyte and not only at the end.
   */
  const [updateProgress, setUpdateProgress] = createSignal<UpdateProgress | undefined>(undefined)
  const updateProgressText = () => {
    const progress = updateProgress()
    if (!progress) return t("update.acting")
    if (progress.phase === "install") return t("update.installing")
    return t(
      "update.downloading",
      formatMb(progress.downloaded, locale()),
      progress.total ? formatMb(progress.total, locale()) : null,
    )
  }
  onMount(() => {
    if (!isTauriDesktop()) return
    let unlisten: (() => void) | undefined
    let gone = false
    void import("@tauri-apps/api/event")
      .then(({ listen }) =>
        listen(UPDATE_PROGRESS_EVENT, (event) => {
          const progress = parseUpdateProgress(event.payload)
          if (progress) setUpdateProgress(progress)
        }),
      )
      .then((stop) => {
        if (gone) stop()
        else unlisten = stop
      })
    onCleanup(() => {
      gone = true
      unlisten?.()
    })
  })
  /*
   * The release the bell announced, and whether the question is open. The
   * dialog is ADE's own (see update/update-dialog.tsx): it names the
   * version, says what happens to the running sessions, and stays up through
   * the download, so the window is never silent between the click and its
   * own closing. Asked every time, sessions or not, because the choice to
   * close and reopen ADE should always be the user's.
   */
  const [latestUpdate, setLatestUpdate] = createSignal<AvailableUpdate | undefined>(undefined)
  const [updateAsk, setUpdateAsk] = createSignal<{ href: string; version: string; running: number } | undefined>(
    undefined,
  )
  /*
   * What the dialog was showing when «Nascondi» put it away, so the bell can
   * bring it back while the download runs, and a failure brings it back by
   * itself: a person who hid the panel and went to work must not learn from
   * silence that the update failed.
   */
  const [hiddenAsk, setHiddenAsk] = createSignal<{ href: string; version: string; running: number } | undefined>(
    undefined,
  )
  const [updateError, setUpdateError] = createSignal<string | undefined>(undefined)
  const [installedVersion] = createResource(async () => {
    if (!isTauriDesktop()) return undefined
    return (await import("@tauri-apps/api/app")).getVersion()
  })
  const runningSessions = () =>
    wb().panes.filter(
      (pane) => !isPanelPane(pane) && (pane.agent ?? pane.model) && pane.status !== "done" && pane.status !== "error",
    ).length
  const installUpdate = (href: string) => {
    if (updating()) return
    const latest = latestUpdate()
    const version = latest && latest.url === href ? latest.version : (/\d+\.\d+\.\d+/.exec(href)?.[0] ?? "")
    setUpdateError(undefined)
    setHiddenAsk(undefined)
    setUpdateAsk({ href, version, running: runningSessions() })
  }
  const showUpdate = () => {
    const hidden = hiddenAsk()
    if (!hidden) return
    setHiddenAsk(undefined)
    setUpdateAsk(hidden)
  }
  const runUpdate = async () => {
    if (updating()) return
    setUpdateError(undefined)
    setUpdateProgress(undefined)
    setUpdating(true)
    try {
      const { invoke } = await import("@tauri-apps/api/core")
      await updateInSteps({
        download: () => invoke("ade_update_download"),
        settle: () => {
          // A take still recording would be left a file nobody can play. Stopping does nothing if none is, and
          // `takeFinished` is what puts a limit on the wait and says why ADE is not closing yet.
          void recorder.stop().then((problem) => problem && report(problem))
          return takeFinished()
        },
        stopMail: () => setInstallingUpdate(true),
        save: () => {
          autosave.flush()
          // The mail waiting for a session is lost with the process otherwise.
          persistMail()
        },
        waitForDisk: () => new Promise((resolve) => setTimeout(resolve, 1500)),
        install: () => invoke("ade_update_install"),
      })
    } catch (error) {
      setUpdating(false)
      setInstallingUpdate(false)
      setUpdateProgress(undefined)
      setUpdateError(errorMessage(error))
      showUpdate()
      report(t("update.installFailed", errorMessage(error)))
    }
  }

  // The tray's words, from the first render and again at every change of language: `t()` reads the locale.
  createEffect(() => {
    const labels = trayLabels()
    void getHost()
      .then((h) => h?.setTrayLabels?.(labels))
      .catch(() => {})
  })

  onMount(() => {
    /*
     * Mail has to keep moving while ADE is minimised — agents message each
     * other whether or not anyone is watching — so a hidden window delivers
     * at the same pace (P1-C1): only the watch half of the round slows down,
     * inside `watchMail`. With no session running a round every three
     * seconds is plenty, unless mail is known to be waiting.
     *
     * A page timer alone cannot keep that pace: hidden for more than 5 minutes,
     * Chromium wakes a chained timer once a minute, and every `ade-msg kv` times
     * out at 10 s. So the native side signals too, when mail reaches the outbox
     * and about once a second (`watch_outbox` in `mailbox.rs`). Only here is it
     * known whether another window covers this one: a visible page drops the
     * pulse (`pulseRuns`). This timer stays as the fallback.
     */
    onCleanup(every(700, () => mailRound(false), { whenHidden: 700 }))
    let stopMailSignal: (() => void) | undefined
    let mailSignalGone = false
    onCleanup(() => {
      mailSignalGone = true
      stopMailSignal?.()
    })
    void getHost()
      .then((host) =>
        host?.onMailboxPending?.((waiting) => {
          if (pulseRuns(waiting, pageHidden())) mailRound(waiting)
        }),
      )
      .then((stop) => {
        if (mailSignalGone) stop?.()
        else stopMailSignal = stop
      })
      .catch(() => {})
    // Usage only feeds what is on screen and `ade-msg stats`: paused while hidden.
    onCleanup(every(15_000, () => refreshUsage()))
    /*
     * Which ragu is installed, for the top bar.
     *
     * Asked of the binary, not of any package.json: the project open here is
     * usually not ragu's own. Once at startup and then very rarely, because
     * the answer only changes when ragu updates itself, and paused while the
     * window is hidden. Every failure is the same silence.
     */
    onCleanup(
      every(
        RAGU_VERSION_EVERY_MS,
        async () => {
          const host = await getHost()
          if (!host?.raguBot) return
          const answer = await host.raguBot(["--version"]).catch(() => null)
          setRaguVersion(parseRaguVersion(answer))
        },
        { immediate: true },
      ),
    )
    void getHost().then(async (host) => {
      void host?.mailboxPublish?.(agentsTable(SPAWNABLE), "agents").catch(() => {})
      const panelVerbs = [
        { panel: "video", verbs: VIDEO_VERBS },
        { panel: "model", verbs: MODEL_VERBS },
        { panel: "app", verbs: SIMULATOR_VERBS },
        { panel: "browser", verbs: BROWSER_VERBS },
      ]
      void host?.mailboxPublish?.(`${USAGE}${panelsHelp(panelVerbs)}`, "usage").catch(() => {})
      void host?.mailboxPublish?.(`${USAGE_DESIGN}\n`, "usage-design").catch(() => {})
      void host?.mailboxPublish?.(`${USAGE_DECISIONI}\n`, "usage-decisioni").catch(() => {})
      const installError = await host?.mailboxInstallError?.().catch(() => null)
      reportMailboxInstallError(installError, report, (raw) => t("mail.adeMsgFailed", mailboxInstallReason(raw)))
    })
  })

  // The list `ade-msg list` prints, rewritten when a session opens, closes or changes state.
  createEffect(() => {
    runningTick()
    const table = sessionsTable(mailPanes())
    void getHost().then((host) => host?.mailboxPublish?.(table, "sessions").catch(() => {}))
  })

  /*
   * What voice needs is a microphone, and nothing more.
   *
   * This used to ask for the browser's SpeechRecognition, which inside the
   * webview ADE ships in is a constructor with no service behind it: it
   * answered every start with an immediate end, no audio and no error. Both
   * engines that remain — the local model and the cloud one — read the
   * microphone themselves, so mediaDevices is the whole requirement.
   */
  const voiceAvailable = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia
  const firstRun = pageFirstRun()
  const voiceNotSetUp = firstRun.includes("no-voice")
  const voiceStore = voiceStorageFor(firstRun)
  const rawSavedVoice =
    typeof localStorage !== "undefined" && !voiceNotSetUp ? localStorage.getItem("voice.settings") : null
  /*
   * ADE Test, read from the mark `dev.tsx` writes before the surface renders:
   * it is synchronous, and the settings are loaded synchronously right here, so
   * asking Tauri again would mean loading twice. An identifier that could not be
   * read is marked too and counts as a test build, as for the key sync.
   */
  const testBuild = testBuildMarked()
  /*
   * `--first-run=no-voice` of ADE Test (`voiceNotSetUp`, above): the profile is read as one that has never set voice
   * up, and no key is read (`startVoiceKey`). `voiceStore` is a memory storage for this run, used to load and to
   * save, so the stored profile and the keychain stay as they are. Empty outside ADE Test (`pageFirstRun`).
   */
  const initialVoice = loadVoiceSettings(voiceStore, { testIdentity: testBuild })
  const [voiceSettings, setVoiceSettings] = createSignal<VoiceSettings>(initialVoice.settings)
  /*
   * The voice's OpenRouter key, in memory only (S6): read from the keychain
   * at start and after the Chiavi API page changes it, and merged into the
   * settings the engine and MAI read. The settings on disk never carry it.
   */
  const [voiceKey, setVoiceKey] = createSignal<string | undefined>(undefined)
  const withVoiceKey = (settings: VoiceSettings): VoiceSettings => {
    const { openRouterApiKey: _stored, ...rest } = settings
    const key = voiceKey()
    return key ? { ...rest, openRouterApiKey: key } : rest
  }
  /** The old key waits for the user's answer on the Chiavi API page: it differs from the keychain's. */
  const [voiceKeyConflict, setVoiceKeyConflict] = createSignal(false)
  const [voiceSettingsOpen, setVoiceSettingsOpen] = createSignal(false)
  const [voiceSettingsSection, setVoiceSettingsSection] = createSignal<string | undefined>(undefined)
  // While settings are open, a key saved outside this page shows up in Riconoscimento (T5b, B3).
  createEffect(() => {
    if (!voiceSettingsOpen() || !keysAvailable()) return
    // Read again as the settings open: a read that failed at start is not left to the next focus or the next 30 s.
    void refreshXaiKey()
    const stop = watchKeychain(() => void refreshXaiKey(), window)
    onCleanup(stop)
  })
  const closeVoiceSettings = () => {
    setVoiceSettingsSection(undefined)
    setVoiceSettingsOpen(false)
  }
  /** One of the sheets on `Sheet` is open: modal, with a focus trap (see `waitsForSheet`). */
  const sheetOpen = () =>
    decisionsOpen() ||
    designOpen() ||
    voiceSettingsOpen() ||
    remoteOpen() ||
    Boolean(recordAsk()) ||
    Boolean(keyRequest())
  const openVoiceSettings = (section?: string) => {
    setVoiceSettingsSection(section)
    setVoiceSettingsOpen(true)
  }

  /*
   * Which CLIs are set up to report their own session id.
   *
   * Read once at start and again after the settings panel changes one, rather
   * than asked per spawn: it is two file reads, it almost never changes, and
   * `startProcess` is already the slowest thing the user waits on.
   */
  const [hookStates, setHookStates] = createSignal<Record<string, HookStatus>>({})
  /* The host, kept for the settings panel, which renders synchronously. */
  const [hookHost, setHookHost] = createSignal<HookHost>({})
  const refreshHooks = async () => {
    const host = await getHost()
    if (!host) return
    setHookHost(() => host)
    const states = await Promise.all(HOOK_TARGETS.map((target) => readHookStatus(host, target)))
    setHookStates(Object.fromEntries(states.map((state) => [state.target.id, state])))
    // An install from an older ADE gets this version's script.
    for (const state of states) {
      if (!state.installed) continue
      const key = `ade.hookScript.${state.target.id}`
      let last: string | undefined
      try {
        last = localStorage.getItem(key) ?? undefined
      } catch {}
      const written = await refreshHookScript(host, state.target, last).catch(() => undefined)
      if (written) {
        try {
          localStorage.setItem(key, written)
        } catch {}
      }
    }
  }

  /*
   * A saved voice chord that ADE also claims resolves to ADE and opens no
   * microphone, and there is nothing on screen to say so — the user presses
   * the shortcut they configured and gets a pane command or nothing at all.
   * The panel says it too, but only once opened; this says it on the way in.
   */
  const shadowedVoiceChords = summarizeVoiceShortcutConflicts(initialVoice.settings, bindings, platform)
  /*
   * The migration to the wake word, kept for the settings panel.
   *
   * The strip above is dismissed and gone; this is the same sentence where the
   * switch that undoes it lives, and it stays until the user turns the rule
   * off or on themselves.
   */
  const migratedToWakeWord = initialVoice.migrations.includes("wake-word")
  const migratedToAlwaysListen = initialVoice.migrations.includes("always-listen")
  const movedToShortcut = initialVoice.migrations.includes("shortcut-only")
  const listeningOff = initialVoice.migrations.includes("listening-off")
  // The local engine is gone and the profile is on the cloud one now; told once (the profile is written back), with
  // what was turned off under it when it listened on its own.
  const localEngineRemoved = initialVoice.migrations.includes("parakeet-removed")
  const cloudListeningOff = initialVoice.migrations.includes("parakeet-listening-off")
  const localEngineNotice = cloudListeningOff
    ? t("voice.parakeetRemovedListeningOff", t("vui.listen.always"))
    : localEngineRemoved
      ? t("voice.parakeetRemoved")
      : undefined
  const movedToName = initialVoice.migrations.some(
    (m) => m === "name-only" || m === "wake-word" || m === "always-listen",
  )
  const agentShortcut = describeShortcut(initialVoice.settings.agentChord, platform)
  const [voiceSettingsNotice, setVoiceSettingsNotice] = createSignal<string | undefined>(
    localEngineNotice ??
      (listeningOff
        ? t("voice.listeningOff", agentShortcut, t("vui.listen.always"))
        : wakeWordEnabled() && !shortcutActivationEnabled() && movedToName
          ? t("voice.nameOnly", agentShortcut, t("vui.listen.manual"))
          : movedToShortcut
            ? t("voice.shortcutOnly", agentShortcut)
            : wakeWordEnabled() && (migratedToWakeWord || migratedToAlwaysListen)
              ? t(
                  "voice.alwaysListening",
                  initialVoice.settings.wakeWord,
                  t("vui.listen.manual"),
                  t("vui.activation.toggle"),
                )
              : undefined),
  )

  const [voiceNotice, setVoiceNotice] = createSignal<string | undefined>(
    [
      /*
       * Listening turned off under the user goes in the strip at the top, not
       * only next to the switch: it is their money and their microphone, and
       * a note that waits for someone to open the voice settings is a note
       * nobody reads.
       */
      listeningOff ? t("voice.listeningOff", agentShortcut, t("vui.listen.always")) : undefined,
      // Also in the strip: listening turned off under the user, and the service the voice now goes to, are theirs to know.
      localEngineNotice,
      initialVoice.corrections.filter((c) => !c.includes("assenti")).length > 0
        ? initialVoice.corrections.filter((c) => !c.includes("assenti")).join(" ")
        : rawSavedVoice !== null && initialVoice.corrections.length > 0
          ? initialVoice.corrections.join(" ")
          : undefined,
      shadowedVoiceChords,
    ]
      .filter((line): line is string => line !== undefined)
      .join(" ") || undefined,
  )

  /*
   * Which of the catalogue this machine can actually start.
   *
   * The new-session form probes for itself when it opens, and voice cannot
   * wait for a form nobody opened: told "avvia una sessione codex" it has to
   * know now whether codex exists here. `probe` is a PATH lookup rather than a
   * run (see `host.probe`), so asking at mount costs a dozen lookups and wakes
   * nothing. While it is still unanswered the voice host reports every agent
   * as available — see `listAgents` for why that, and not "assente".
   */
  const [agentStatuses] = createResource(async () =>
    // Caught here: a resource read outside a Suspense boundary rethrows its
    // failure, and losing the catalogue is not worth breaking `listAgents`.
    detectAgents((await getHost())?.probe).catch(() => undefined),
  )

  const voiceHost = createAdeVoiceHost({
    wb,
    setWb,
    project,
    runCommand: (id) => runCommand(id),
    isRunning,
    // Dictated text goes into the line and is not submitted: it counts as typed.
    getRunningSession: (id) => {
      const session = running.get(id)
      return session && { session, write: (text: string) => typeAsUser(id, text), kill: () => void closeSuspendedTree(session) }
    },
    openFile: (path) => openFile(path),
    appendLine: (id, text, kind) => appendLine(id, text, kind),
    tellPane: (id, text) => tellPane(id, text),
    permissions,
    isTyping: (id) => lineBegun(id),
    mayType: (id) => mayType(id),
    typeLine: (paneId, session, text, options) => {
      const real = running.get(paneId) ?? (session as any)?.session ?? session
      return typeLineOutcome(real as SpawnedSession, text, { unlessBusy: true, ...options })
    },
    questionOpen: (id) => questionOpen(id),
    answerPermission: (id, ans) => answerPermission(id, ans),
    confirmVoiceSend: (id, approved) => {
      if (approved) voiceSendDecisions.set(id, "approved")
      else voiceSendDecisions.set(id, "rejected")
    },
    getHost,
    recents,
    agentAvailability: () => agentStatuses(),
    codexFallback: () => voiceSettings().codexFallback === true,
    switchProject: (root) => switchProjectTo(root),
    // M11: a dictated path outside the project or the recent ones is asked, not opened.
    confirm: (question) => askYesNo(question, { ok: t("voice.path.open"), cancel: t("voice.path.cancel") }),
    openAgentSession: (input) => openVoiceSession(input),
  })

  /*
   * No transcriber is built here on purpose. The engine builds one from the
   * chosen backend every time it starts, so switching between the local model
   * and the cloud engine in the settings panel takes effect on the next press
   * instead of after a reload — which is what a single instance pinned at
   * mount cost us before.
   */
  const noMicrophone = {
    start: async () => {
      throw new Error(t("voice.noMic"))
    },
    stop: async () => {},
    onPartial: () => {},
    onFinal: () => {},
    onError: () => {},
  }
  /*
   * S33: how loud the reply is while it plays, for the agent's sphere. Piper's
   * sentences are measured from their WAV; the system voice has no samples, so
   * while it speaks the meter pulses instead.
   */
  const playbackMeter = createPlaybackMeter()
  const webSpeaker =
    typeof window !== "undefined" && "speechSynthesis" in window
      ? createWebSpeechSpeaker({ lang: () => (bcp47()) })
      : createFakeSpeaker()
  const systemSpeaker = {
    ...webSpeaker,
    speak: async (text: string) => {
      const stop = playbackMeter.pulse()
      try {
        await webSpeaker.speak(text)
      } finally {
        stop()
      }
    },
    cancel: () => webSpeaker.cancel(),
  }
  const [voiceInstalled, setVoiceInstalled] = createSignal(false)
  const [voiceDownloading, setVoiceDownloading] = createSignal(false)
  const [voiceFailure, setVoiceFailure] = createSignal<NaturalVoiceFailure>()
  /** How the Piper download started from the panel is going (K3), while it goes. */
  const [piperProgress, setPiperProgress] = createSignal<InstallProgress>()
  /** The Kokoro pack as the host reports it, and what the panel started on it (K6). */
  const [kokoroPack, setKokoroPack] = createSignal<PackState>({})
  const kokoro = createPackController({
    provider: "kokoro",
    host: getHost,
    get: kokoroPack,
    set: setKokoroPack,
    fallback: t("voice.download.failed"),
    sizeBytes: KOKORO_DOWNLOAD_BYTES,
  })
  /*
   * «Prova»: a sentence in the language of the voice, so the reply-language
   * rule does not hand an English voice's sample to Ugo. Kokoro's and Lessac's
   * are English; the rest follow the interface.
   */
  const testReplyVoice = () => {
    const settings = voiceSettings()
    const voice = activeReplyVoice(localReplyVoice(settings), locale())
    // MAI reads Italian only: its sample is the Italian one, one sentence, through the same speaker as a reply.
    const english =
      !isMaiVoice(settings.replyVoice) &&
      (Boolean(kokoroVoice(settings.replyVoice)) || voice === "lessac" || (voice === "system" && locale() === "en"))
    void speaker.speak(english ? t("vui.replies.sample.en") : t("vui.replies.sample.it"))
  }

  // The local voices are asked about the local voice: under MAI that is the one underneath, not Rosa.
  const activePiperVoice = () => activeReplyVoice(localReplyVoice(voiceSettings()), locale())
  /*
   * The voice the speaker is actually asking the host for, which is not always
   * the one the panel shows: a Kokoro voice on an Italian reply is spoken by
   * Piper, and it is Piper's download that has to be tracked. The panel's own
   * choice stays `activePiperVoice`, and K6 is where the two are put together.
   */
  const speakingVoice = () => speakingReplyVoice(localReplyVoice(voiceSettings()), voiceSettings().ttsLocale, locale())
  // The failure is looked for with the voice that is actually speaking, not with
  // the one the panel shows: they differ as soon as a Kokoro voice meets an
  // Italian reply, and a download error recorded under one and looked for under
  // the other is an error that never appears.
  const voiceError = createMemo(() => naturalVoiceFailureFor(voiceFailure(), speakingVoice()))
  const clearVoiceFailure = (voice: string) => {
    setVoiceFailure((current) => clearNaturalVoiceFailure(current, voice))
  }
  const failNaturalVoice = (voice: string, problem: unknown) => {
    const message =
      (problem instanceof Error ? problem.message : String(problem ?? "")).trim() || t("voice.download.failed")
    setVoiceFailure({ voice, problem: message })
    if (voice === speakingVoice()) report(t("voice.download.report", message))
  }

  const checkVoiceInstalled = async () => {
    const v = speakingVoice()
    if (v === "system") {
      setVoiceInstalled(true)
      clearVoiceFailure(v)
      return
    }
    try {
      const host = await getHost()
      if (!host?.ttsPiperStatus) {
        if (speakingVoice() === v) setVoiceInstalled(true)
        return
      }
      const st = await host.ttsPiperStatus(v)
      if (speakingVoice() !== v) return
      setVoiceInstalled(Boolean(st.installed))
      if (st.installed) clearVoiceFailure(v)
    } catch {
      if (speakingVoice() === v) setVoiceInstalled(false)
    }
  }

  /*
   * S15: replies in Piper's voice where the desktop host has it, with the
   * system voice underneath while it downloads or when it fails. The host is
   * looked up per call, so the browser harness simply never gets past status.
   */
  /*
   * Piper's 63 MB are fetched only after the user pressed «Scarica voce» in the voice settings or in the Agent checklist (once, remembered): a fresh
   * profile speaks with the system voice until then, and a reply never starts a download by itself (review N8).
   */
  const DOWNLOAD_CONSENT_KEY = "ade.voice.download-consent"
  let consentedNow = false
  const downloadConsented = () => {
    if (consentedNow) return true
    try {
      return localStorage.getItem(DOWNLOAD_CONSENT_KEY) === "1"
    } catch {
      return false
    }
  }
  const [maiBlocked, setMaiBlocked] = createSignal<MaiFailureKind | undefined>(undefined)
  /** Why the streaming transcription is or is not writing, as the open transcriber last said. */
  const [streamState, setStreamState] = createSignal<StreamState | undefined>(undefined)
  /** The xAI key's masked tail from the keychain, `null` without one; undefined until read. Never the value. */
  const [xaiKeyMasked, setXaiKeyMasked] = createSignal<string | null | undefined>(undefined)
  /** The last read of the keychain failed: «could not read» is not «no key», and the settings say so. */
  const [xaiKeyUnreadable, setXaiKeyUnreadable] = createSignal(false)
  /*
   * A key saved or removed changes whether the voice is set up: the shortcuts are claimed or dropped now, not at the next launch.
   * A failed read is tried again after a short back-off; see `createXaiKeyWatch`.
   */
  const xaiKeyWatch = createXaiKeyWatch({
    list: () => keysService.list(),
    masked: xaiKeyMasked,
    setMasked: setXaiKeyMasked,
    setUnreadable: setXaiKeyUnreadable,
    setUpWith: (hasXaiKey) => isVoiceSetUp({ ...voiceSettings(), hasXaiKey }),
    claim: () => void registerGlobalShortcuts?.(voiceSettings()),
  })
  onCleanup(() => xaiKeyWatch.stop())
  const refreshXaiKey = async () => {
    // `--first-run=no-voice` of ADE Test: no key, here as in the list of the agent's needs.
    if (voiceNotSetUp) return setXaiKeyMasked(null)
    if (keysAvailable()) await xaiKeyWatch.refresh()
  }
  // Read once the keychain answers: only whether there is a key, and its masked tail (T5b).
  createEffect(() => {
    if (keysAvailable()) void refreshXaiKey()
  })
  // The socket the streaming backend speaks over: kept, so removing the xAI key can close it.
  const sttTransport = createSttStreamTransport()
  const xaiKeyEffects: XaiKeyEffects = {
    retryStream: () => voiceEngine.retryStream(),
    markReady: () => setStreamState({ kind: "ready" }),
    cancelSocket: () => sttTransport.cancel(),
    refresh: () => void refreshXaiKey(),
  }
  // ADE Test never spends a key: with no key, MAI reads locally in silence.
  const maiClient = {
    apiKey: () => (testBuild ? undefined : voiceSettings().openRouterApiKey || undefined),
    fetchFn: (input: string, init: RequestInit) => fetch(input, init),
  }
  /*
   * The heavy half of the voice: the speakers, the microphone meter, what the voice spends, and the engine.
   *
   * Built the first time something asks for them (`voiceEngine` and `speaker` below), never at start: they are most of
   * the voice package, with its Effect runtime, and a user who has not turned the voice on has no use for a byte of it.
   * The package is taken with `import()` here, so the bundler keeps it out of the first load.
   */
  const buildVoiceRuntime = async () => {
    const voice = await import("@ragu/voice")
    const naturalSpeaker = voice.createNaturalSpeaker({
      mayDownload: () => downloadConsented(),
      /*
       * Which voice speaks, and in which language — one answer, because the voice
       * is chosen *for* the language and two of them could come apart. The
       * language is the one of the reply as its text says it, and the setting is
       * what answers when the text says nothing: a reply in Italian is read in
       * Italian, which is what keeps a Kokoro voice from reading it with an
       * English mouth. See `replyLocale`.
       */
      voiceFor: (detected) => {
        const settings = voiceSettings()
        // Under MAI this speaker reads what MAI does not, in the profile's local voice.
        const local = localReplyVoice(settings)
        // Not called `locale`: that is the language of the window, and it is asked
        // for one line below.
        const spoken = replyLocale(local, detected, interfaceLocale(locale(), settings.ttsLocale))
        return { voice: speakingReplyVoice(local, spoken, locale()), locale: spoken }
      },
      status: async (voice) => {
        const host = await getHost()
        // Which backend reads the voice decides which command answers: Piper's
        // voices are files of their own, Kokoro's four are one 219 MB download, and
        // asking the wrong backend about a voice it does not have is a question
        // with no answer.
        if (isKokoroVoice(voice as ReplyVoice)) {
          // The panel's shape: undefined means this build cannot run Kokoro at all,
          // which is not the same as a pack that is not there yet.
          const pack = host?.ttsLocalStatus ? await host.ttsLocalStatus("kokoro") : undefined
          return { supported: pack !== undefined, installed: pack?.installed ?? false }
        }
        if (host?.ttsPiperStatus) return host.ttsPiperStatus(voice)
        return { supported: false, installed: false }
      },
      install: async (voice) => {
        const host = await getHost()
        if (isKokoroVoice(voice as ReplyVoice)) {
          if (host?.ttsLocalInstall) return host.ttsLocalInstall("kokoro")
        } else if (host?.ttsPiperInstall) {
          return host.ttsPiperInstall(voice)
        }
        throw new Error(t("voice.noHost.download"))
      },
      synthesize: async (voice, text, token, ttsLocale) => {
        const host = await getHost()
        // The locale goes across as what the G2P is asked for, not as the setting:
        // `en-GB` is `en` for espeak, and K1 measured that asking for `en-gb` fails
        // outright. This is the boundary where that becomes true.
        const lang = g2pLocale(ttsLocale)
        // A Kokoro voice is read by the other backend, and it takes the voice id
        // too: its four voices are speaker numbers inside one model, not four files.
        if (isKokoroVoice(voice as ReplyVoice)) {
          if (host?.ttsLocalSpeak) return host.ttsLocalSpeak("kokoro", voice, text, token, lang)
          throw new Error(t("voice.noHost"))
        }
        if (!host?.ttsPiperSpeak) throw new Error(t("voice.noHost"))
        return host.ttsPiperSpeak(voice, text, token, lang)
      },
      cancel: async (tokens) => {
        const host = await getHost()
        // L'annullamento di Kokoro e' solo qui: l'host non ha un comando e una
        // richiesta gia' mandata finisce. Il segno arriva lo stesso e la frase che
        // non e' ancora partita non parte.
        await host?.ttsPiperCancel?.(tokens)
      },
      stop: async () => {
        const host = await getHost()
        // I due figli sono uno per backend: fermare quello che stava parlando, e la
        // catena si rimette sola al turno dopo.
        await host?.ttsLocalStop?.()
        return (await host?.ttsPiperStop?.()) ?? { busy: false }
      },
      stopOnCreate: true,
      play: (wav, signal) => {
        // A take keeps the assistant's voice as its own track (S36).
        recorder.noteVoice(wav)
        return playWav(wav, signal, voiceSettings().outputDeviceId, playbackMeter, () => {
          // The device the user picked is not there: the answer comes out of the
          // default speakers, and it says so once instead of never.
          report(t("vui.device.missing"), "warning")
        })
      },
      fallback: systemSpeaker,
      fallbackNotice: () => t("vui.reply.fallbackNotice"),
      // Said once for the profile, not at every start of ADE.
      fallbackNoticeSeen: () => {
        try {
          return localStorage.getItem("ade.voice.fallback-notice") === "1"
        } catch {
          return false
        }
      },
      onFallbackNotice: () => {
        try {
          localStorage.setItem("ade.voice.fallback-notice", "1")
        } catch {
          // Said again next time, which is harmless.
        }
      },
      onInstall: (voice, state, problem) => {
        if (voice !== speakingVoice()) return
        if (state === "ready") {
          setVoiceInstalled(true)
          setVoiceDownloading(false)
          clearVoiceFailure(voice)
        } else if (state === "downloading") {
          setVoiceDownloading(true)
        } else if (state === "failed") {
          setVoiceInstalled(false)
          setVoiceDownloading(false)
          // A download the user cancelled from the panel is not a failure (K6 review).
          void getHost().then(async (host) => {
            if (!(await installCancelled(host, "piper"))) failNaturalVoice(voice, problem)
          })
        }
      },
    })
    /*
     * What the voice spends in a day, made once: listening and the replies write
     * the same day under the same key, and two tallies on one key would each
     * write over the other's figure.
     */
    const voiceSpend = voice.createSpendTally(typeof localStorage !== "undefined" ? localStorage : null, Date.now())
    /*
     * MAI in front of the local voices: an Italian reply on a MAI voice goes to
     * MAI, everything else — and whatever MAI cannot read — to the speaker above,
     * which falls from Piper to the system voice as before.
     */
    const maiSpeaker = voice.createMaiSpeaker({
      voiceFor: (text) => {
        const settings = voiceSettings()
        const voice = maiReplyVoice({ text, ui: locale(), chosen: settings.replyVoice, local: localReplyVoice(settings) })
        return { voice, locale: "it-IT" }
      },
      hasKey: () => Boolean(maiClient.apiKey()),
      client: maiClient,
      local: naturalSpeaker,
      play: (wav, signal) => {
        recorder.noteVoice(wav)
        return playWav(wav, signal, voiceSettings().outputDeviceId, playbackMeter, () => {
          report(t("vui.device.missing"), "warning")
        })
      },
      notice: voice.maiFallbackNotice,
      spend: { tally: voiceSpend, settle: (id) => voice.settleMai(id, maiClient) },
      onState: setMaiBlocked,
    })
    /*
     * The whole reply counts for the sphere, synthesis included: a long first
     * sentence takes Piper longer than the sphere waits, and it flew home and
     * back before the voice started.
     */
    const speaker = {
      ...naturalSpeaker,
      speak: async (text: string) => {
        const stop = playbackMeter.reply()
        try {
          await maiSpeaker.speak(text)
        } finally {
          stop()
        }
      },
      cancel: () => maiSpeaker.cancel(),
      prefetch: (text: string) => maiSpeaker.prefetch?.(text),
      // Opening the microphone warms the voice that will answer: under a MAI voice that can answer, none.
      prepare: () => {
        if (isMaiVoice(voiceSettings().replyVoice) && maiSpeaker.available()) return
        naturalSpeaker.prepare()
      },
    }

    /*
     * The level meter drives the mic ring and the settings panel's waveform, and
     * nothing else. A second getUserMedia stream is the one part of starting up
     * that can fail on its own — a headless webview, a denied prompt — so its
     * failure is swallowed here: losing the animation must never cost the user
     * the ability to speak.
     */
    const rawMicMeter = voiceAvailable ? voice.createMicMeter() : undefined
    const micMeter = rawMicMeter
      ? {
          start: async () => {
            try {
              await rawMicMeter.start()
            } catch {
              // level display only; recognition runs on its own stream
            }
          },
          onLevel: (cb: (level: number) => void) => rawMicMeter.onLevel(cb),
          // Passed through: the engine tells the meter which microphone to open
          // so the ring animates off the same device recognition is reading.
          setDevice: (deviceId: string | undefined) => rawMicMeter.setDevice(deviceId),
          stop: () => rawMicMeter.stop(),
          get isRunning() {
            return rawMicMeter.isRunning
          },
        }
      : undefined

    const voiceEngine = voice.createVoiceEngine({
      host: voiceHost,
      spendTally: voiceSpend,
      settings: voiceSettings(),
      // The socket the streaming backend speaks over: built here, over the Rust
      // host, and handed to whichever backend the settings chose.
      backendOptions: { grokStreamOptions: { transport: sttTransport, onStreamState: setStreamState } },
      // A tap on a dictation chord held to speak closed it unseen: said, so the press is not dead.
      onDictationTap: () =>
        report(t("vui.dictation.tapHint", describeShortcut(voiceSettings().transcriptionChord, platform)), "info"),
      ...(voiceAvailable ? {} : { transcriber: noMicrophone }),
      speaker,
      micMeter,
      now: () => Date.now(),
      /*
       * What the planning provider said, beside the sentence the user heard. It
       * is the only way to tell a "riprova fra un momento" that keeps coming back
       * because of a rate limit from one that will because the key is wrong, and
       * a 401 quotes the key it refused — so it is scrubbed before it is shown,
       * and the Italian sentence is the only thing said out loud.
       */
      onProviderError: (detail) => report(scrubSecrets(detail)),
      getContext: () => ({
        focusedPaneId: wb().focusedId,
      }),
    })
    return { engine: voiceEngine, speaker, maiSpeaker, naturalSpeaker }
  }

  /*
   * The engine as the bar, the agent view and the keys hold it: idle until it is asked to start (`voice/lazy-engine`).
   *
   * The runtime is reached only through it (`voiceEngine.runtime()`): a speaker taken some other way would build an engine
   * this stand-in does not know about, and the settings changed afterwards would never reach it.
   */
  const voiceEngine = createLazyVoiceEngine({
    settings: voiceSettings,
    load: buildVoiceRuntime,
    // A chord, the orb or a spoken alert that finds the voice did not load must say so, not do nothing.
    onLoadError: () => report(t("vui.load.failed"), "warning"),
  })
  /** The reply voice, for the places that speak or warm it up; the speakers themselves are built with the runtime. */
  const speaker = {
    speak: async (text: string) => (await voiceEngine.runtime()).speaker.speak(text),
    prepare: () => {
      void voiceEngine
        .runtime()
        .then((runtime) => runtime.speaker.prepare())
        .catch(() => {})
    },
  }
  /** MAI's speaker, for the settings panel's «Riprova». */
  const maiSpeaker = {
    retry: () => {
      void voiceEngine
        .runtime()
        .then((runtime) => runtime.maiSpeaker.retry())
        .catch(() => {})
    },
  }

  const downloadNaturalVoice = async () => {
    if (voiceDownloading()) return
    // The click is the consent; remembered, so a later start does not ask again.
    consentedNow = true
    try {
      localStorage.setItem(DOWNLOAD_CONSENT_KEY, "1")
    } catch {
      // Without storage the consent lasts until the page is reloaded.
    }
    const v = activePiperVoice()
    setVoiceDownloading(true)
    speaker.prepare()
    if (v === "system") {
      setVoiceInstalled(true)
      clearVoiceFailure(v)
      setVoiceDownloading(false)
      return
    }
    let stopFollowing = () => {}
    const host = await getHost()
    try {
      if (!host?.ttsPiperInstall) throw new Error(t("voice.noHost.download"))
      // K3's progress, read while the install runs: the command answers only at the end.
      stopFollowing = followInstall(host, "piper", setPiperProgress)
      await host.ttsPiperInstall(v)
      if (activePiperVoice() !== v) return
      setVoiceInstalled(true)
      clearVoiceFailure(v)
    } catch (error) {
      if (activePiperVoice() !== v) return
      setVoiceInstalled(false)
      // Annulla in the panel ends the download with an error: it was asked for, it is not one.
      if (!(await installCancelled(host, "piper"))) failNaturalVoice(v, error)
    } finally {
      stopFollowing()
      setPiperProgress(undefined)
      if (activePiperVoice() === v) setVoiceDownloading(false)
    }
  }

  const hasVoiceAgent = createMemo(() => {
    const statuses = agentStatuses()
    if (!statuses) return true
    const engine = voiceSettings().agentEngine
    if (engine === "claude") {
      return statuses.find((s) => s.agent.id === "claude-code")?.availability !== "assente"
    }
    if (engine === "codex") {
      return statuses.find((s) => s.agent.id === "codex")?.availability !== "assente"
    }
    return statuses.some(
      (s) => (s.agent.id === "claude-code" || s.agent.id === "codex") && s.availability !== "assente",
    )
  })

  // Status only: never starts a download. Looking at Agent or Voice must not
  // pull 63 MB; that happens from the checklist button or when the voice speaks.
  const preloadNaturalVoice = () => {
    void checkVoiceInstalled()
  }

  /*
   * What ADE left in a project's `.ade/` and no longer needs goes when the project opens: the browser captures past the last fifty, the
   * results and design notes older than thirty days (`session/ade-prune.ts`). Once for each project in a run of ADE, after it opens and
   * out of the way: it never delays anything and a failure is nothing.
   */
  const prunedProjects = new Set<string>()
  createEffect(
    on(
      () => project()?.root,
      (root) => {
        if (!root || prunedProjects.has(root)) return
        prunedProjects.add(root)
        void getHost().then((host) => (host ? pruneProject(host, root, Date.now()) : undefined))
      },
    ),
  )

  // S15: the moment the microphone wakes, load the reply voice so the first answer is not the slow one.
  createEffect(
    on(
      () => voiceEngine.isRunning(),
      (running) => {
        if (running) {
          preloadNaturalVoice()
          if (voiceSettings().speakReplies !== false && voiceEngine.activeMode() === "agent") speaker.prepare()
        }
      },
      { defer: true },
    ),
  )

  createEffect(
    on(
      () => wb().view === "agent",
      (isAgent) => {
        if (isAgent) preloadNaturalVoice()
      },
      { defer: true },
    ),
  )

  createEffect(
    on(
      () => voiceSettingsOpen(),
      (open) => {
        if (open) preloadNaturalVoice()
        // What the host has of Kokoro, asked when the panel opens: it can change under ADE.
        if (open) void kokoro.refresh()
        /*
         * The panel shows today's spend, a stop for spending and the warning, and they are the engine's: a stand-in reads them as
         * zero and blank, which hides a real spend. Building the engine opens no microphone.
         */
        if (open) void voiceEngine.ensure().catch(() => {})
      },
      { defer: true },
    ),
  )

  /* Set once the native shell has registered the voice hotkeys; see onMount. */
  let registerGlobalShortcuts: ((settings: VoiceSettings) => Promise<void>) | undefined
  /* The chords the system refused at the last registration, shown in the voice settings. */
  const [shortcutRefusals, setShortcutRefusals] = createSignal<Partial<Record<VoiceMode, string>>>({})
  /* Nothing was claimed at the last registration because voice is not set up: one neutral note says so (`shortcutsNote`). */
  const [shortcutsNotClaimed, setShortcutsNotClaimed] = createSignal(false)

  /*
   * Always-on listening: whether ADE should hold the microphone open by
   * itself. Needs something to transcribe with — without a key the cloud
   * engine would greet every launch with an error nobody asked for.
   */
  const listensByItself = (s: VoiceSettings) =>
    wakeWordEnabled() &&
    voiceAvailable &&
    s.alwaysListen &&
    s.activation === "wake-word" &&
    s.mode === "agent" &&
    Boolean(s.openRouterApiKey)
  const listenForName = () => {
    // Not the user's hand: a stop for spending is not lifted by a launch.
    if (!voiceEngine.isRunning()) void voiceEngine.start("agent", { waitForName: true, automatic: true })
  }

  const handleVoiceSettingsChange = async (next: VoiceSettings) => {
    // Once they have been in here and changed something, the note is spent —
    // and the profile was written back on the way in, so it does not return.
    setVoiceSettingsNotice(undefined)
    const before = listensByItself(voiceSettings())
    const choosesMai = next.replyBackend === "mai" && voiceSettings().replyBackend !== "mai"
    const previousVoice = activePiperVoice()
    const stored = saveVoiceSettings(next, voiceStore, { testIdentity: testBuild })
    // The key is not the panel's to change: it is the keychain's, whatever `next` says.
    const saved = { ...stored, settings: withVoiceKey(stored.settings) }
    setVoiceSettings(saved.settings)
    const nextVoice = activeReplyVoice(localReplyVoice(saved.settings), locale())
    if (nextVoice !== previousVoice) {
      setVoiceFailure(undefined)
      setVoiceInstalled(nextVoice === "system")
      setVoiceDownloading(false)
      void checkVoiceInstalled()
    }
    await voiceEngine.updateSettings(saved.settings)
    await registerGlobalShortcuts?.(saved.settings)
    // The user just picked the paid voice and has no key: ragu's is offered to it now, not before (audit MOD-9).
    if (choosesMai && !voiceKey()) {
      const host = await voiceKeyHost()
      const copied = host ? await copyRaguKey(host) : undefined
      if (copied) await applyVoiceKey(copied)
    }
    const after = listensByItself(saved.settings)
    // The switch is the switch: on opens the microphone, off closes it.
    if (after && !before) listenForName()
    else if (before && !after && voiceEngine.isRunning()) void voiceEngine.stop()
  }

  /** The voice's key as the keychain has it now, in memory and in the engine. */
  const applyVoiceKey = async (key: string | undefined) => {
    const before = listensByItself(voiceSettings())
    setVoiceKey(key || undefined)
    const settings = withVoiceKey(voiceSettings())
    setVoiceSettings(settings)
    await voiceEngine.updateSettings(settings)
    if (listensByItself(settings) && !before) listenForName()
    await registerGlobalShortcuts?.(settings)
  }

  const voiceKeyHost = async (): Promise<VoiceKeyHost | undefined> => {
    const host = await getHost()
    if (!host?.listSecrets || !host.saveSecret || !host.deleteSecret || !host.voiceKey) return undefined
    return {
      list: () => host.listSecrets!(),
      save: (draft) => host.saveSecret!(draft),
      remove: (name) => host.deleteSecret!(name),
      read: () => host.voiceKey!(),
    }
  }
  const legacyVoiceKey: LegacyVoiceKey = {
    read: () => readLegacyOpenRouterKey(),
    clear: () => clearLegacyOpenRouterKey(),
  }

  /** After the Chiavi API page saved or deleted the voice's entry. */
  const refreshVoiceKey = async () => {
    const host = await voiceKeyHost()
    if (host) await applyVoiceKey(await host.read().catch(() => undefined))
  }

  /** The Chiavi API page's answer to a conflict between the old key and the keychain's. */
  const answerVoiceKeyConflict = async (choice: "voice" | "keychain") => {
    const host = await voiceKeyHost()
    if (!host) return
    await resolveVoiceKeyConflict(host, legacyVoiceKey, choice)
    setVoiceKeyConflict(false)
    if (choice === "voice") clearOpenRouterKeyRemoved()
    await refreshVoiceKey()
  }

  /**
   * ragu's OpenRouter key from its `auth.json`, copied into the keychain, or undefined. Never under ADE Test's identity
   * (`syncOpenRouterKey`): its profiles would get the user's paid key.
   */
  const copyRaguKey = async (host: VoiceKeyHost): Promise<string | undefined> => {
    const shell = await getHost()
    if (!shell?.homeDir || !shell.readTextFile) return undefined
    let copied: string | undefined
    await syncOpenRouterKey({
      identifier: async () => (await import("@tauri-apps/api/app")).getIdentifier(),
      homeDir: () => shell.homeDir!(),
      readTextFile: (path, maxBytes) => shell.readTextFile!(path, maxBytes),
      save: async (key) => {
        await saveVoiceKey(host, key)
        copied = key
      },
      removed: isOpenRouterKeyRemoved,
    })
    return copied
  }

  /*
   * At start: the key moves out of browser storage into the keychain (once),
   * the keychain's is read into memory, and ragu's `auth.json` is copied only
   * for a profile that chose the paid MAI voice (audit MOD-9): a fresh profile
   * starts on a local voice and never gets the key behind the user's back. A
   * profile that picks MAI later gets the copy at that moment
   * (`handleVoiceSettingsChange`).
   */
  const startVoiceKey = async () => {
    if (voiceNotSetUp) return
    const host = await voiceKeyHost()
    if (!host) {
      // No keychain (the browser build): the old key, in memory, is all there is.
      await applyVoiceKey(legacyVoiceKey.read())
      return
    }
    const migration = await migrateVoiceKey(host, legacyVoiceKey)
    if (migration.kind === "conflict") setVoiceKeyConflict(true)
    if (migration.kind === "failed") {
      console.warn("ADE: chiave OpenRouter non spostata nel portachiavi:", migration.reason)
    }
    let key = await host.read().catch(() => undefined)
    if (!key && voiceSettings().replyBackend === "mai") key = await copyRaguKey(host)
    await applyVoiceKey(key)
  }

  const isScreenLocked = async () => {
    // Set from a test driving the page, in a dev build only: a lock cannot be
    // staged on the user's PC, and a release must not read it.
    const staged = import.meta.env.DEV
      ? (window as unknown as { __adeSessionLockedForTest?: unknown }).__adeSessionLockedForTest
      : undefined
    if (typeof staged === "boolean") return staged
    if (!isTauriDesktop()) return false
    const { invoke } = await import("@tauri-apps/api/core")
    return (await invoke("session_locked")) === true
  }

  const proactiveAlerts = createProactiveAlerts({
    now: () => Date.now(),
    isLocked: isScreenLocked,
    isEnabled: () => voiceSettings().spokenAlerts === true,
    listensForAnswer: () => voiceSettings().alertsListen === true,
    isBusy: () => voiceEngine.isBusy(),
    speak: async (text) => {
      await speaker.speak(text)
    },
    openResponseWindow: async (options) => {
      await voiceEngine.openResponseWindow(options)
    },
    isPermissionPending: (paneId) => questionOpen(paneId),
    isDecisionOpen: (k) => {
      const decs = decisionsRegister.state()?.decisions
      return Boolean(decs?.some((d) => d.k === k && d.status === "aperta"))
    },
    report: (text) => report(text, "info"),
  })

  /** ADE's window is hidden in the tray (G11): set by Rust's `ade-window-hidden`/`ade-window-shown`. */
  let hiddenInTray = false

  onMount(() => {
    preloadNaturalVoice()
    if (listensByItself(voiceSettings())) listenForName()
    /* Paused only while the PC is locked or asleep; see `voice/listen-guard.ts`. */
    const guard = createListenGuard({
      now: () => Date.now(),
      isLocked: isScreenLocked,
      isHidden: () => hiddenInTray,
      isDictating: () => voiceEngine.activeMode() === "transcription",
      isLatched: () => voiceEngine.isLatched(),
      shouldListen: () => listensByItself(voiceSettings()),
      isListening: () => voiceEngine.isRunning(),
      isPaused: () => voiceEngine.listenPaused(),
      isHalted: () => voiceEngine.listenHalted(),
      pause: () => voiceEngine.pauseListening(),
      resume: () => voiceEngine.start("agent", { waitForName: true, automatic: true }),
      restart: async () => {
        await voiceEngine.stop()
        await voiceEngine.start("agent", { waitForName: true, automatic: true })
      },
    })
    /* `every` and not a bare interval, and a hidden window does not slow it: a
       lock is what the guard is here to notice, and a minimised ADE is how
       listening to it looks for most of the day. What to ask the guard is the
       guard's own decision, and it asks nothing with the voice off. */
    const stopGuard = pollListenGuard(guard)
    onCleanup(stopGuard)
  })

  const completionTurns = new Map<string, number>()

  // Proactive alerts: session completed work
  createEffect(
    on(
      () => wb().panes.map((p) => ({ id: p.id, title: p.title, status: p.status })),
      (currentPanes, previousPanes) => {
        if (!previousPanes) return
        for (const pane of currentPanes) {
          const prev = previousPanes.find((p) => p.id === pane.id)
          if (!prev) continue
          if (pane.status === "working" && prev.status !== "working") {
            completionTurns.set(pane.id, (completionTurns.get(pane.id) ?? 0) + 1)
            continue
          }
          if (prev.status === "working" && pane.status === "idle") {
            // Read here, not in the source above: a pane's lines change with every chunk it prints.
            const lines = wb().panes.find((p) => p.id === pane.id)?.lines ?? []
            proactiveAlerts.notifyCompletion(pane.id, pane.title, lines, completionTurns.get(pane.id) ?? 0)
          }
        }
      },
      { defer: true },
    ),
  )

  // Proactive alerts: open decision awaiting in register
  createEffect(
    on(
      () => decisionsRegister.state()?.decisions,
      (decisions) => {
        if (!decisions) return
        for (const dec of decisions) {
          if (dec.status === "aperta") {
            const latest = dec.history.at(-1)
            proactiveAlerts.notifyDecision(
              dec.k,
              dec.title,
              `${dec.openedAt}:${dec.history.length}:${latest?.type ?? "aperta"}:${latest?.at ?? ""}`,
            )
          }
        }
      },
      { defer: true },
    ),
  )

  // Too many sentences sent in an hour: said on screen, listening goes on.
  createEffect(
    on(
      () => voiceEngine.listenWarning(),
      (warning) => {
        if (warning) report(warning, "warning")
      },
      { defer: true },
    ),
  )

  const pttHandler = createPushToTalkHandler(voiceEngine)

  onCleanup(() => {
    void voiceEngine.stop()
  })

  /*
   * Plugins.
   *
   * Built here rather than in a provider because everything the runtime needs
   * is already a local of this function — the workbench signal, the project,
   * the palette — and a context would only be a way to reach them from
   * further away. `packages/ade/src/plugin/` holds the machinery; what is
   * wired here is the four places a plugin can reach ADE.
   */
  const pluginIO: DiscoveryIO = {
    async readTextFile(path, maxBytes) {
      const host = await getHost()
      if (!host?.readTextFile) throw new Error(t("plugins.error.noDesktopHost"))
      return host.readTextFile(path, maxBytes)
    },
    async exists(path) {
      const host = await getHost()
      return (await host?.exists?.(path)) ?? false
    },
  }

  const pluginRuntime = createAdePluginRuntime({
    io: pluginIO,
    load: importPluginModule,
    internal: ({ status, registry }) => [createManagerPlugin(status, registry), createModsPlugin()],
    async trust(root, plugins) {
      /*
       * Consent is a question about code that is about to run. The loader
       * refuses every file plugin first, so the dialog would be asking the
       * user to authorize nothing: `hasConsent` and the question below come
       * back the day the loader does (brief: bloccare il caricatore).
       */
      if (FILE_PLUGINS_DISABLED) return true
      let stored: string | null = null
      try {
        stored = localStorage.getItem(CONSENT_KEY)
      } catch {
        // No storage: ask every time.
      }
      if (hasConsent(stored, root, plugins)) return true
      const { ask } = await import("@tauri-apps/plugin-dialog")
      const allowed = await ask(consentQuestion(root, plugins), {
        title: t("plugins.consent.title"),
        kind: "warning",
        okLabel: t("plugins.consent.run"),
        cancelLabel: t("plugins.consent.later"),
      })
      if (allowed) {
        try {
          localStorage.setItem(CONSENT_KEY, withConsent(stored, root, plugins))
        } catch {
          // Approved for this start only.
        }
      }
      return allowed
    },
    host: {
      data: {
        project: () => {
          const current = project()
          if (!current) return undefined
          return { name: current.name, root: current.root, branch: current.branch }
        },
        session: {
          list: () =>
            wb()
              .panes.filter((pane) => !isPanelPane(pane))
              .map(toPluginSession),
          get: (id) => {
            const pane = wb().panes.find((item) => item.id === id)
            return pane && !isPanelPane(pane) ? toPluginSession(pane) : undefined
          },
          focused: () => {
            const pane = wb().panes.find((item) => item.id === wb().focusedId)
            return pane && !isPanelPane(pane) ? toPluginSession(pane) : undefined
          },
        },
      },
      showPalette: () => setPaletteOpen(true),
      onPaneOpened: (pane) => {
        setWb((w) =>
          addPane(w, {
            id: pane.id,
            title: pane.title,
            // A plugin tile has no process, so the only honest status is the
            // one that draws no liveness sweep.
            status: "done",
            model: "—",
            mode: "plugin",
            ...here(),
            lines: [],
            plugin: { pluginId: pane.pluginId, name: pane.name },
          }),
        )
      },
      onPaneClosed: (paneId) => setWb((w) => closePane(w, paneId)),
    },
  })

  /*
   * Reloaded when the project changes, because what is declared is the
   * project's business: `.nikcli/tui.json` belongs to the checkout, and the
   * plugins of the project you just left have no reason to keep a section in
   * the sidebar of the one you just opened.
   */
  createEffect(
    on(
      () => project()?.root,
      (root) => {
        void pluginRuntime.start(root)
      },
    ),
  )

  // Synchronously, at the top level of the component: an `onCleanup` after an
  // await has a null owner and is a silent no-op.
  onCleanup(() => {
    void pluginRuntime.dispose()
  })

  // True while the saved workspace could not be read and has no copy: the autosave leaves it alone (`session/unreadable.ts`).
  let workspaceSaveBlocked = false
  // A restore of the kept copy is under way: nothing may write over it before the page reloads.
  let workspaceRestoring = false
  // The full-storage notice is said once until a save works again.
  let saveFailedTold = false

  // Load recents and workspace on mount
  onMount(async () => {
    const startedAt = Date.now()
    const host = await getHost()
    setHasHost(!!host)

    /*
     * Not awaited: it decides whether a spawn passes a nonce, and the panes
     * restored below take seconds to start. Holding the splash on two file
     * reads to win the id of a session that is not running yet is the wrong
     * trade — a session started before the answer arrives simply resumes the
     * way it did before the hook existed.
     */
    void refreshHooks()

    // Load recents
    const savedRecents = localStorage.getItem("ade.recents")
    if (savedRecents) {
      setRecents(parseRecents(savedRecents))
    }
    // Which of them are gone, asked in the background: marked, not removed.
    if (host?.exists) void missingRecents(recents(), host.exists).then(setMissingRoots)

    themeState.restore()
    setBooting(t("boot.restore"))

    // Load workspace
    // A save that does not parse is copied aside before the autosave can write (`session/unreadable.ts`).
    const savedWorkspace = readSavedWorkspace(localStorage, Date.now())
    let restored: WorkspaceState | undefined
    if (savedWorkspace.state) {
      /*
       * An install pane saved by 0.18.0 has no `installFor` and its task is the install line: both boot paths would
       * type it again. Dropped here, once, before either reads the list; the next save writes it without them.
       */
      const state: WorkspaceState = {
        ...savedWorkspace.state,
        panes: savedWorkspace.state.panes.filter((pane) => !isSavedInstallPane(pane)),
      }
      restored = state
      setWb(fromWorkspaceState(state))
      for (const pane of sessionsToResume(state)) restorePlanned.add(pane.id)
      for (const pane of liveToReopen(wb().panes, restorePlanned, state)) restorePlanned.add(pane.id)
      // The suspended sessions' queues, now that their panes are back (P1-C6).
      // Also for a pane resumed just before ADE closed: its mail waits for the session to start again.
      heldLines.push(...parseSuspendedMail(readStored(SUSPENDED_MAIL_KEY)).filter((line) => paneExists(line.paneId)))
    }
    if (savedWorkspace.unreadable) {
      workspaceSaveBlocked = savedWorkspace.saveBlocked
      // Damaged text is not cured by updating ADE (F3): only a newer version's is told to update.
      report(
        savedWorkspace.saveBlocked
          ? t("workspace.unreadableNoCopy")
          : savedWorkspace.reason === "broken" && savedWorkspace.copyKey
            ? t("workspace.unreadableBroken", savedWorkspace.copyKey)
            : t("workspace.unreadable"),
        "warning",
      )
    } else {
      // A copy kept by an older build that this one reads: offered back, never put back by itself.
      const copy = restorableCopy(localStorage)
      if (copy) {
        setNotices((list) =>
          addNotice(list, { kind: "info", text: t("workspace.restore.offer"), restore: copy.key, at: Date.now() }),
        )
      }
    }
    // The messages held for a busy session when ADE closed, and the lines held for one that was running (`restoreMail`).
    await restoreMail(host)

    // Discover project
    if (host) {
      setBooting(t("boot.project"))
      const here = host.currentDir ? await host.currentDir() : ""
      const own = host.ownFolders ? await host.ownFolders() : []
      if (own.length > 0) {
        const { list, changed } = cleanOwnRecentsOnce(recents(), own, localStorage)
        if (changed) {
          setRecents(list)
          localStorage.setItem("ade.recents", serializeRecents(list))
        }
      }
      const saved = restored?.projectPath
      // The last project's folder gone: ADE opens no project, and says why (the saved sessions still restart, each in its own folder).
      const gone = saved ? await refuseMissingRoot(host, saved) : false
      // The first run opens no folder: the empty project screen offers «Apri una cartella» (UX-5).
      const path = startFolder({
        saved,
        gone,
        hasRecents: recents().length > 0,
        hasPanes: (restored?.panes.length ?? 0) > 0,
        here,
        ownFolders: own,
      })
      const p = path ? await discoverProject(host, path) : undefined
      if (p) {
        setProject(p)

        const newRecents = addRecent(recents(), { root: p.root, name: p.name })
        setRecents(newRecents)
        localStorage.setItem("ade.recents", serializeRecents(newRecents))

        setWb((w) => ({ ...w, projectPath: p.root, focusedId: focusInProject(w, p) }))
      }

      /*
       * Restarting what was running when the app went away.
       *
       * A pty is a child of this process: closing the window kills it, and a
       * machine restart kills everything, so no session literally survives.
       * What can survive is the session's identity — its agent, its directory
       * and the task it was given — and starting that work again on open is
       * what "the sessions come back" can actually mean.
       *
       * Only after the project resolves (there may be none: the last one's folder is gone, and each pane
       * brings its own), and only for sessions that were live and
       * carry a task: a finished one has nothing to resume, and a task-less
       * one would launch an agent with an empty prompt.
       */
      if (restored) {
        /*
         * Planned all at once, not one at a time.
         *
         * The CLIs that cannot be asked for a specific conversation can only
         * offer "the most recent one in this directory", and two panes both
         * taking that offer reopen the same conversation and then race each
         * other inside it. `planRestore` hands the claim out once.
         */
        /*
         * And checked against the disk first: an id ADE pinned is only a
         * conversation once the agent has written one. Resuming an id that was
         * never used prints "No conversation found" and opens a thread under
         * an id nobody recorded — on every restart, forever. The agent runs in
         * `p.root` (see `startProcess`), so that is where its transcript is.
         */
        // Per agent, and not awaited: no session waits for another agent's check, and the window does not wait for any (WB-8).
        const toResume = sessionsToResume(restored)
        const byAgent = restoreByAgent(
          toResume,
          (saved) => saved.agent,
          async (saved) => {
            // The conversation the pane last switched to, when ADE closed before reading it.
            const reported = await adoptLastReport(saved).catch(() => undefined)
            const pane = reported ? { ...saved, resumeId: reported } : saved
            // The pane's own folder first: with the last project gone there is no open project, and each pane still
            // restarts in its own (`startProcess` finds its project and says when its folder is missing).
            const folder = restoreFolder(pane, p?.root)
            return {
              agentId: pane.agent,
              cwd: folder,
              ...(pane.resumeId !== undefined ? { resumeId: pane.resumeId } : {}),
              missing: await conversationMissing(pane.agent, pane.resumeId, folder).catch(() => false),
              pane,
            }
          },
          ({ session, plan, sharedWith }) => {
            // The panes are on the screen while their checks run: the user may have closed this one, or pressed «Riprendi».
            if (!paneExists(session.pane.id) || running.has(session.pane.id) || reopening.busy(session.pane.id)) {
              restorePlanned.delete(session.pane.id)
              return
            }
            if (sharedWith) {
              // The conversation stays with the other pane: this one must not reopen it by its saved id.
              setWb((w) => updatePane(w, session.pane.id, { resumeId: undefined }))
              tellPane(session.pane.id, t("resume.shared", sharedWith.pane.title))
            }
            void reopening
              .run(session.pane.id, () =>
                startProcess(session.pane.id, session.pane.agent, session.pane.task ?? "", plan),
              )
              .finally(() => restorePlanned.delete(session.pane.id))
          },
        )

        /*
         * And the sessions that were alive but had nothing to resume (a terminal).
         *
         * Not the ones that had ended: an exit, 0 or not, and a start that
         * failed wait for a click on "Riprendi". Reopened here, a session closed
         * with /exit ran `claude --resume` by itself at every start (prova 4,
         * item 12). `reopen` asks for the conversation by id when there is one,
         * and starts the agent fresh when there is not.
         */
        // With its own agent's claims, once handed out: a pane planned `here` has not reported its id yet.
        const plannedIds = new Set(toResume.map((saved) => saved.id))
        for (const pane of liveToReopen(wb().panes, plannedIds, restored)) {
          void (byAgent.get(pane.agent ?? pane.model ?? "") ?? Promise.resolve(new Set<string>()))
            .then((claims) =>
              paneExists(pane.id)
                ? reopen(pane, undefined, claimedByRestore(claims, pane.agent ?? pane.model ?? "", restoreFolder(pane, p?.root)))
                : undefined,
            )
            .finally(() => restorePlanned.delete(pane.id))
        }
      } else restorePlanned.clear()
    } else restorePlanned.clear()

    /*
     * The splash stays up for a moment even when there was nothing to wait
     * for.
     *
     * On a warm start the whole of the above finishes in under a hundred
     * milliseconds, and a screen that appears and vanishes in that time is a
     * flash of something the user cannot read — worse than no splash at all.
     * A floor, not a delay: when the start really does take two seconds the
     * splash goes the moment it is over.
     */
    const remaining = splashRemainingMs(startedAt, Date.now())
    if (remaining > 0 && booting() !== undefined) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, remaining)
        skipSplashResolver = () => {
          clearTimeout(timer)
          resolve()
        }
      })
    }
    setBooting(undefined)
    // The local speech model that was removed left its download in the webview's storage: dropped once, after the screen is up.
    void dropLegacyParakeet()
  })

  const autosave = createAutosave({
    // The revision and not the store: reading `wb()` subscribes to nothing,
    // because a store is tracked per property and the save cares about all of
    // them.
    changed: revision,
    write: () => {
      if (workspaceRestoring) return
      // The save that could not be read has no copy: it is tried again, and stays as it is until it has one.
      if (workspaceSaveBlocked) {
        if (!retryUnreadableCopy(localStorage, Date.now())) return
        workspaceSaveBlocked = false
      }
      // Unwrapped: serialising walks every pane and every line, and doing that
      // through the store's proxy would subscribe whatever happens to be
      // tracking to the entire workbench.
      let text = ""
      try {
        text = serializeWorkspace(toWorkspaceState(unwrap(wbStore)))
        localStorage.setItem("ade.workspace", text)
        saveFailedTold = false
      } catch {
        // The copies the user turned down are the room it can take back (WB2-3): once more, before it says so.
        if (text !== "" && dropIgnoredCopies(localStorage) > 0) {
          try {
            localStorage.setItem("ade.workspace", text)
            saveFailedTold = false
            return
          } catch {}
        }
        // Full storage: said once. It must not escape (a timer or `pagehide` has nobody to catch it, and `runUpdate` would stop).
        if (!saveFailedTold) {
          saveFailedTold = true
          report(t("workspace.saveFailed"))
        }
      }
    },
  })

  // Keydown listener
  onMount(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const resolution = resolveVoiceOrAdeKey(bindings, voiceSettings(), e, platform)

      /*
       * Voice shortcuts take absolute precedence everywhere, even inside terminals or text inputs!
       * Intercepted in capture phase with stopPropagation so xterm cannot swallow them.
       */
      if (resolution.type === "voice-agent" || resolution.type === "voice-transcription") {
        e.preventDefault()
        e.stopPropagation()
        const mode = resolution.type === "voice-agent" ? "agent" : "transcription"
        if (!voiceSettings().openRouterApiKey) {
          if (wb().view !== "agent") {
            setWb((w) => ({ ...w, view: "agent" }))
            return
          }
        }
        if (holdsToTalk(voiceSettings(), mode)) {
          const chord = mode === "agent" ? voiceSettings().agentChord : voiceSettings().transcriptionChord
          void pttHandler.onKeyDown(parseChord(chord, platform), e, mode)
        } else {
          if (e.repeat) return
          void voiceEngine.toggle(mode)
        }
        return
      }

      /*
       * Inside a terminal, the terminal gets the key.
       *
       * xterm renders into a textarea, and the guard below let every Ctrl
       * chord through on the grounds that a bare letter in a text field is
       * typing while Ctrl+something is a command. In a terminal it is the
       * other way round: Ctrl+W deletes a word, Ctrl+N walks the history,
       * Ctrl+Shift+V pastes. ADE was taking all three — and Ctrl+W did not
       * just steal a keystroke, it closed the pane and killed the agent
       * running in it. On Windows and Linux, where `mod` is Ctrl, that is a
       * daily occurrence.
       */
      const isTerminal = Boolean(target?.closest?.('[data-slot="pane-terminal"]'))
      if (isTerminal && resolution.type === "ade" && !runsFromTerminal(resolution.commandId ?? "", platform)) return
      // And inside the palette, its Ctrl+N and Ctrl+P walk the list (`paletteStep`).
      if (target?.closest?.('[data-component="palette"]') && paletteStep(e) !== 0) return

      const isInput = target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable
      if (isInput && !e.ctrlKey && !e.metaKey && !e.altKey) return
      // Nor a close, from a text field: the chord is swallowed, so it closes neither the pane nor the window.
      if (
        isInput &&
        resolution.type === "ade" &&
        resolution.commandId &&
        NOT_FROM_TEXT_FIELDS.has(resolution.commandId)
      ) {
        e.preventDefault()
        return
      }

      if (resolution.type === "ade") {
        if (resolution.commandId && isHandledCommand(resolution.commandId)) {
          e.preventDefault()
          e.stopPropagation()
          // Held down, the key repeats: the command ran on the press.
          if (!firesOnPress(e)) return
          void runCommand(resolution.commandId)
        }
        return
      }
    }

    const handleKeyUp = (e: KeyboardEvent) => {
      if (pttHandler.holds() && pttHandler.shouldReleaseKey(e.key, e.code)) {
        e.preventDefault()
        e.stopPropagation()
        void pttHandler.onKeyUp(e.key, e.code)
      }
    }

    const handleBlur = () => {
      if (pttHandler.holds()) {
        void pttHandler.onBlur()
      }
    }

    let closingConfirmed = false
    let isHandlingClose = false

    /*
     * Closing the window is the one way out of ADE that `close` cannot guard.
     * A modified buffer lives only in memory, so quitting with one open loses
     * it as completely as closing its pane would; and a reload ends every
     * running agent (`mustConfirmLeaving`).
     */
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      // A restore asked its own question first; a second one would come after the saved sessions were put back.
      if (closingConfirmed || workspaceRestoring) return
      const unsavedBuffers = Object.values(buffers()).filter((buffer) => buffer.dirty).length
      if (!mustConfirmLeaving({ unsavedBuffers, runningSessions: running.size })) return
      event.preventDefault()
      // Browsers ignore the text and show their own, but setting returnValue
      // is still what makes the prompt appear at all.
      event.returnValue = ""
    }

    let unlistenClose: (() => void) | undefined
    let unlistenHide: (() => void) | undefined
    let unlistenHidden: (() => void) | undefined
    let unlistenShown: (() => void) | undefined
    if (isTauriDesktop()) {
      void import("@tauri-apps/api/event").then(({ listen }) => {
        listen<{ requestId?: number }>("ade-window-close-requested", async (event) => {
          const requestId = event.payload?.requestId
          /*
           * Acknowledged before anything else, even when a question is already open: Rust asks the same question
           * again when a click finds it acknowledged and unanswered, and the page answering the ack in a few ms is
           * what disarms that timer. Behind the guard below the second ask went unanswered and closed the window
           * with the agents at work (Architect's review of F6a, O1).
           */
          try {
            const { invoke } = await import("@tauri-apps/api/core")
            await invoke("ade_close_ack", { requestId })
          } catch {}
          if (isHandlingClose) return
          isHandlingClose = true
          const closeForGood = async () => {
            await takeFinished()
            return closeAfterSaving({
              flush: () => autosave.flush(),
              close: async () => {
                try {
                  const { invoke } = await import("@tauri-apps/api/core")
                  await invoke("ade_confirm_close", { requestId })
                } catch {
                  const { getCurrentWindow } = await import("@tauri-apps/api/window")
                  await getCurrentWindow().close()
                }
              },
            })
          }

          try {
            const working = countWorkingSessions(wb().panes, running)
            const payload = event.payload as { requestId?: number; gatewayOn?: boolean } | undefined
            const gatewayOn = payload?.gatewayOn ?? gatewayBar?.hasActive() ?? false
            if (!shouldConfirmWindowClose({ working, gatewayOn })) {
              closingConfirmed = true
              await closeForGood()
              return
            }

            const message = closeConfirmationMessage({ working, gatewayOn })
            const allowed = await askCloseConfirmation(message)
            if (allowed) {
              closingConfirmed = true
              await closeForGood()
            } else {
              try {
                const { invoke } = await import("@tauri-apps/api/core")
                await invoke("ade_cancel_close", { requestId })
              } catch {}
            }
          } finally {
            isHandlingClose = false
          }
        }).then((unlisten) => {
          unlistenClose = unlisten
        })

        /*
         * The X with a bot's gateway on hides ADE to the tray (G11): said
         * first, and with sessions at work asked (`surface/tray-hide.ts`).
         * Rust waits a few seconds for `ade_tray_take`, then hides anyway.
         */
        listen<{ requestId?: number }>("ade-window-hide-requested", async (event) => {
          const requestId = event.payload?.requestId
          const { invoke } = await import("@tauri-apps/api/core")
          if (requestId === undefined || !(await invoke<boolean>("ade_tray_take", { requestId }).catch(() => false)))
            return
          const working = wb().panes.filter((pane) => isWorkingAgentPane(pane, running))
          const storage = (() => {
            try {
              return window.localStorage
            } catch {
              return undefined
            }
          })()
          const plan = planHide({ working: working.length, noticed: trayNoticed(storage) })
          const dialog = await import("@tauri-apps/plugin-dialog")
          if (plan.kind === "ask") {
            const buttons = hideButtons()
            const answer = await dialog
              .message(t("tray.hide.working", plan.working), { title: "ADE", kind: "warning", buttons })
              .catch(() => undefined)
            const choice = hideChoice(answer, buttons)
            if (choice === "keep") return
            if (choice === "close-sessions") await closer.closeAll(working.map((pane) => pane.id))
          } else if (plan.kind === "notice") {
            await dialog.message(t("tray.hide.notice"), { title: "ADE", kind: "info" }).catch(() => undefined)
            markTrayNoticed(storage)
          }
          await invoke("ade_hide_to_tray").catch(() => {})
        }).then((unlisten) => {
          unlistenHide = unlisten
        })
        // Hidden: no microphone open in a window nobody sees; the guard brings listening back with the window.
        listen("ade-window-hidden", () => {
          hiddenInTray = true
          if (voiceEngine.isRunning()) void voiceEngine.pauseListening()
        }).then((unlisten) => {
          unlistenHidden = unlisten
        })
        listen("ade-window-shown", () => {
          hiddenInTray = false
        }).then((unlisten) => {
          unlistenShown = unlisten
        })
      })
    }

    window.addEventListener("keydown", handleKeyDown, true)
    window.addEventListener("keyup", handleKeyUp, true)
    window.addEventListener("blur", handleBlur)
    window.addEventListener("beforeunload", handleBeforeUnload)
    // The voice's OpenRouter key: from the keychain, after moving the old one there (S6).
    void startVoiceKey().catch(() => {})

    // The bots' gateways: a message from a chat becomes a turn of its bot (G4).
    // Rust reads no chat until this listens; the cleanup is registered before
    // the await, so a reloaded workbench never answers a chat twice.
    if (gatewayControllerOn(isTauriDesktop())) {
      let gateway: { stop: () => void } | undefined
      let gatewayGone = false
      onCleanup(() => {
        gatewayGone = true
        gateway?.stop()
      })
      void import("../bots/gateway/bridge")
        .then(({ startAppGatewayController }) =>
          startAppGatewayController({
            botName: (path) => botNameFromRoster(path) ?? path.split(/[/\\]/).pop()?.replace(/\.md$/, "") ?? path,
          }),
        )
        .then((started) => (gatewayGone ? started.stop() : (gateway = started)))
        .catch((error) => console.warn("ADE: gateway dei bot non avviato", error))
    }

    if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)) {
      /*
       * The cleanup is registered here, before the first await. It used to be
       * an `onCleanup` at the end of the async block below, where Solid has no
       * owner and the call does nothing: closing the workbench left the global
       * hotkeys registered and the listener alive.
       */
      let disposed = false
      let releaseGlobal: (() => void) | undefined
      onCleanup(() => {
        disposed = true
        releaseGlobal?.()
      })
      void (async () => {
        try {
          const { listen } = await import("@tauri-apps/api/event")
          const { invoke } = await import("@tauri-apps/api/core")

          /*
           * Registered from the settings as they are now, and again whenever
           * they change: the panel used to save a new chord that the OS kept
           * ignoring until the next launch, while the old one still opened
           * the microphone from anywhere.
           *
           * Through the serialiser, because a second save arriving while this
           * one is still claiming used to unregister what it had just claimed:
           * the chords the user kept were whichever finished last.
           */
          const syncGlobalShortcuts = serialiseRegistrations(async (settings: VoiceSettings) => {
            // The xAI key is the keychain's, not the settings': only that it is there, read as the claim starts.
            const { failed, notSetUp } = await registerVoiceShortcuts(
              { ...settings, hasXaiKey: typeof xaiKeyMasked() === "string" },
              {
                unregisterAll: () => invoke("unregister_global_voice_shortcuts") as Promise<void>,
                register: (chord) => invoke("register_global_voice_shortcut", { chord }) as Promise<void>,
                report: (message) => report(message, "warning"),
              },
            )
            setShortcutsNotClaimed(notSetUp === true)
            setShortcutRefusals(refusalsOf(failed))
          })

          registerGlobalShortcuts = syncGlobalShortcuts
          await syncGlobalShortcuts(voiceSettings())

          /*
           * The OS takes a registered hotkey before the webview sees the key,
           * so inside ADE's own window this event is the only keydown these
           * chords ever produce. It has to do everything the window listener
           * does for them: tell the two features apart by chord, and honour
           * push-to-talk on the release.
           */
          const unlisten = await listen<unknown>(GLOBAL_VOICE_EVENT, (event) => {
            const action = globalVoiceAction(event.payload, voiceSettings(), platform)
            if (action.kind === "ignore") return
            if (action.kind === "unknown") {
              // Said, never guessed: see `globalVoiceAction`.
              report(unknownChordMessage(action.chord), "warning")
              return
            }

            if (action.kind === "release") {
              // No key to compare: the native side already said the chord let go.
              // Nothing held, nothing released.
              void pttHandler.onKeyUp()
              return
            }
            if (holdsToTalk(voiceSettings(), action.mode)) {
              const chord = action.mode === "agent" ? voiceSettings().agentChord : voiceSettings().transcriptionChord
              void pttHandler.onKeyDown(parseChord(chord, platform), { repeat: false }, action.mode)
              return
            }
            void voiceEngine.toggle(action.mode)
          })

          releaseGlobal = () => {
            releaseGlobal = undefined
            unlisten()
            registerGlobalShortcuts = undefined
            void invoke("unregister_global_voice_shortcuts").catch(() => {})
          }
          // Closed while the awaits above were still running.
          if (disposed) releaseGlobal()
        } catch (e) {
          console.warn("Inizializzazione scorciatoia globale saltata:", e)
        }
      })()
    }

    onCleanup(() => {
      unlistenClose?.()
      unlistenHide?.()
      unlistenHidden?.()
      unlistenShown?.()
      window.removeEventListener("keydown", handleKeyDown, true)
      window.removeEventListener("keyup", handleKeyUp, true)
      window.removeEventListener("blur", handleBlur)
      window.removeEventListener("beforeunload", handleBeforeUnload)
    })
  })

  // Commands
  // Behind an open sheet, what opens something to type into would open it under the sheet's focus trap.
  /** The focused pane, when it is one of the open project's: what close, suspend and kill act on. */
  const focusedHere = () => focusedInOpenProject(wb(), project())

  const runCommand = guardedBySheet(sheetOpen, async (id: string) => {
    // Returns, because the last line of this function closes the palette.
    // See `keepsPaletteOpen` for why that is not a detail.
    if (keepsPaletteOpen(id)) {
      setPaletteOpen(true)
      return
    }

    /*
     * Plugin commands are dispatched before ADE's own chain, and by shape
     * rather than by lookup in a list.
     *
     * `parseCommandId` only answers for the `plugin:<id>:<command>` form, and
     * `trust.ts` is what guarantees no ADE command can ever take that form —
     * so this branch cannot shadow a built-in, and a built-in cannot shadow a
     * plugin. The handler is still looked up in the registry: a command whose
     * plugin has been disposed since the palette drew the row is gone, and
     * running nothing is the right answer.
     */
    const qualified = parseCommandId(id)
    if (qualified) {
      const entry = pluginRuntime.registry.findCommand(id)
      // Awaited, so a command that throws is caught here rather than becoming
      // an unhandled rejection with no plugin named in it.
      if (entry) {
        await Promise.resolve()
          .then(() => entry.run())
          .catch((error) => {
            console.error(`[ade.plugin] ${entry.pluginId} command ${entry.commandId} failed`, error)
          })
      }
      setPaletteOpen(false)
      return
    }

    // A maximised pane would hide the one this opens: the grid comes back first (prova 4, item 13).
    setWb((w) => showsAllForNewPane(w, id))

    if (id === "session.new") {
      // A pane is born because a process is starting, never before: the button
      // opens the launch screen and the launch screen creates the panes.
      setStarting(true)
    } else if (id === "project.open") {
      const host = await getHost()
      if (host) {
        const p = await openProject(host)
        if (p) {
          setProject(p)
          // The panes of the project being left stay: their sessions keep running, and keep talking to the others.
          setWb((w) => ({ ...w, projectPath: p.root, expandedId: undefined, focusedId: focusInProject(w, p) }))
          const newRecents = addRecent(recents(), { root: p.root, name: p.name })
          setRecents(newRecents)
          localStorage.setItem("ade.recents", serializeRecents(newRecents))
        }
      }
    } else if (id === "pane.close") {
      // A shortcut or the palette: an agent at work is ended only on a yes (ALTO 6).
      const target = focusedHere()
      if (target) closer.close(target, { confirmRunning: true })
    } else if (id === "pane.expand") {
      if (wb().focusedId) setWb((w) => expandPane(w, w.focusedId!))
    } else if (id === "pane.deliverNow") {
      // The click's road: the same one message, and a question on the screen takes it back.
      const target = focusedHere()
      if (target) pressDeliverNow(target)
    } else if (id === "pane.rename") {
      // Handled by the pane itself: the title is edited where it is shown.
      requestRename(wb().focusedId)
    } else if (id === "pane.resize") {
      /*
       * The grip is where the arrows resize, and a terminal keeps Tab, so a session pane cannot be tabbed to it: the palette
       * is the way in, and Esc on the grip the way back. After a tick: the palette is still closing, and its trap and its
       * hand-back of the focus would take the grip's.
       */
      const tile = wb().focusedId
      if (tile) setTimeout(() => focusResizeGrip(tile), 0)
    } else if (id === "view.toggle") {
      setWb((w) => ({ ...w, view: nextView(w.view) }))
    } else if (id.startsWith("view.")) {
      // Matched against the list rather than parsed off the id, so a command
      // called "view.anything" cannot put the workbench in a view that has no
      // branch to render it.
      // Only a section the bar shows: a hidden one has no command to run (S40).
      const target = VISIBLE_VIEWS.find((view) => `view.${view}` === id)
      if (target) setWb((w) => ({ ...w, view: target }))
    } else if (id === "theme.set.light" || id === "theme.set.dark" || id === "theme.set.glass") {
      themeState.set(id === "theme.set.light" ? "light" : id === "theme.set.dark" ? "dark" : "glass")
    } else if (id === "sidebar.toggle") {
      toggleSidebar()
    } else if (id === "theme.toggle") {
      // The attribute goes on ADE's own root, not the document's: ADE is mounted
      // inside another application and must not restyle its host.
      themeState.toggle()
    } else if (id === "video.new") {
      /*
       * Opened empty. The panel has its own picker over the project's media,
       * and guessing a file would be guessing which of a dozen recordings
       * the user meant — and the agent can open one itself with
       * `@ade video open <percorso>`.
       */
      setWb((w) =>
        addPane(w, {
          id: newPaneId("v"),
          title: t("pane.video.title"),
          status: "working",
          model: "—",
          mode: "video",
          videoPath: "",
          ...here(),
          lines: [],
        }),
      )
    } else if (id === "update.check") {
      void checkForUpdates()
    } else if (id === "decisions.open") {
      handleOpenDecisions()
    } else if (id === "design.open") {
      handleOpenDesign()
    } else if (id === "decisions.pane") {
      openDecisionsPane()
    } else if (id === "design.pane") {
      openDesignPane()
    } else if (id === "raguverse.pane") {
      void openRaguversePane()
    } else if (id === "model.new") {
      // Opened empty, like the video panel; a model file clicked in the tree opens it directly.
      openModel("")
    } else if (id === "app.new") {
      /*
       * Opened empty: the panel lists the dev servers the project's config
       * points at, and guessing one to load would load the wrong app half
       * the time — or ADE's own Vite server.
       */
      setWb((w) =>
        addPane(w, {
          id: newPaneId("a"),
          title: t("pane.simulator.title"),
          status: "working",
          model: "—",
          mode: "app",
          appUrl: "",
          ...here(),
          lines: [],
        }),
      )
    } else if (id === "browser.new") {
      const newId = newPaneId("b")
      setWb((w) =>
        addPane(w, {
          id: newId,
          title: t("newPane.browser"),
          status: "working",
          model: "—",
          mode: "browser",
          // Where a dev server usually is. The pane has an address bar, so this is
          // a starting point rather than a decision the user is stuck with.
          browserUrl: DEFAULT_PREVIEW_URL,
          /*
           * The project's own id, like every other pane.
           *
           * "ws-browser" was not a workspace: `gridPanes` keeps only the panes
           * whose `workspaceId` matches the open project, so with a project open
           * the browser pane was created, given the focus, and then drawn
           * nowhere — and the next Ctrl+W closed a pane the user could not see.
           * It worked in the browser harness only because `project()` is
           * undefined there and the filter is skipped.
           */
          ...here(),
          lines: [],
        }),
      )
    } else if (id === "session.suspend") {
      const target = focusedHere()
      if (target) void suspendSession(target)
    } else if (id === "process.kill") {
      const target = focusedHere()
      if (target && isRunning(target)) {
        void closeSuspendedTree(running.get(target))
        running.delete(target)
        touchRunning()
        setWb((w) =>
          updatePane(w, target, {
            status: "error",
            activity: "killed",
            lines: [
              ...(w.panes.find((p) => p.id === target)?.lines || []),
              { kind: "note", text: t("pane.killed") },
            ],
          }),
        )
      }
    } else if (id === "voice.toggle") {
      if (!voiceSettings().openRouterApiKey) {
        if (wb().view !== "agent") {
          setWb((w) => ({ ...w, view: "agent" }))
          return
        }
      }
      void voiceEngine.toggle()
    } else if (id === "record.toggle") {
      // Closed first: the folder dialog may open, and a palette left open behind it takes another Enter.
      setPaletteOpen(false)
      const problem =
        recordState().status === "recording"
          ? await recorder.stop()
          : await startRecording({ kind: "window" }, { mic: recordMic() })
      if (problem) report(problem)
    } else if (id === "record.mic") {
      applyRecordMic(!recordMic())
    } else if (id === "record.quality") {
      /*
       * Cycled rather than a submenu: three levels, and the palette row
       * already says which one is on and what it costs a minute. The write
       * and the notice are `applyRecordQuality`'s, shared with the settings
       * panel.
       */
      applyRecordQuality(cycleQuality(recordQuality()))
    } else if (id === "record.export") {
      void exportLastTake()
    } else if (id === "record.folder") {
      await pickRecordDir()
    } else if (id === "voice.settings") {
      openVoiceSettings("voice-sec-mode")
    } else if (id === "settings.open") {
      openVoiceSettings()
    } else if (id === "shortcuts.open") {
      openVoiceSettings("general/shortcuts")
    } else if (id === "panes.closeGone") {
      await closer.closeAll(
        wb()
          .panes.filter((pane) => pane.gone && !running.has(pane.id))
          .map((pane) => pane.id),
      )
    } else if (id === "recents.forgetGone") {
      const count = recents().filter((entry) => isMissingRecent(missingRoots(), entry.root)).length
      if (count > 0 && (await askYesNo(t("confirm.forgetGone", count), { ok: t("confirm.forgetGone.ok"), cancel: t("confirm.forgetGone.cancel") }))) {
        const next = withoutMissing(recents(), missingRoots())
        setRecents(next)
        localStorage.setItem("ade.recents", serializeRecents(next))
        setMissingRoots(new Set<string>())
        // The notice's «Togli dall'elenco» has nothing left to remove.
        setNoticeAction(undefined)
      }
    } else if (parseDesignVariantCommand(id)) {
      const wanted = parseDesignVariantCommand(id)!
      const proposal = designRegister.state()?.proposals.find((candidate) => candidate.k === wanted.k)
      // The proposal's one sheet, where every variant is (notifiche-design); the browser pane's Design mode is gone.
      if (proposal) {
        setChoiceStart(proposal.k)
        setDesignOpen(true)
      } else report(t("design.variant.missing", wanted.k, wanted.variant))
    } else if (id.startsWith("project.recent.")) {
      const root = id.slice("project.recent.".length)
      const host = await getHost()
      if (host && !(await refuseMissingRoot(host, root))) {
        const p = await discoverProject(host, root)
        setProject(p)
        setWb((w) => ({ ...w, projectPath: p.root, expandedId: undefined, focusedId: focusInProject(w, p) }))
        const newRecents = addRecent(recents(), { root: p.root, name: p.name })
        setRecents(newRecents)
        localStorage.setItem("ade.recents", serializeRecents(newRecents))
      }
    }
    // Moving focus between panes is not handled here: the grid measures its own
    // columns, so `SessionGrid` owns the arrow keys and answers with the real
    // geometry rather than a guess made from the window size.
    setPaletteOpen(false)
  })

  const allCommands = createMemo(() => {
    // Reading the tick is what makes "uccidi processo" enable itself the moment
    // a process starts, and disable itself when it dies.
    runningTick()
    return buildCommands({
      workbench: wb(),
      recents: recents(),
      missingRecent: (root) => isMissingRecent(missingRoots(), root),
      designVariants: (designRegister.state()?.proposals ?? [])
        .filter((proposal) => proposal.status !== "chiusa")
        .map((proposal) => ({
          k: proposal.k,
          title: proposal.title,
          variants: proposal.variants.map((variant) => variant.name),
        })),
      hasHost: hasHost(),
      running: new Set(running.keys()),
      sidebarHidden: sidebarHidden(),
      platform,
      voiceAvailable,
      voiceActive: voiceEngine.isRunning(),
      voiceChord: voiceSettings().agentChord,
      ...(wb().focusedId ? { suspendCheck: suspendCheckFor(wb().focusedId!) } : {}),
      deliverNowOffered: Boolean(wb().focusedId && deliverNowPanes().has(wb().focusedId!) && deliverNow.offered(wb().focusedId!)),
      recording: recordState().status === "recording",
      recordMic: recordMic(),
      recordQuality: `${qualityLabel(qualityLevel(recordQuality()))} (${sizePerMinute(qualityLevel(recordQuality()))})`,
      // Read through the registry signal, so a plugin loading or being torn
      // down changes the palette without anything having to refresh it.
      pluginCommands: pluginRuntime.registry.commands().map((command) => ({
        id: command.key,
        title: command.title,
        group: command.group,
        keywords: command.keywords,
      })),
    })
  })

  /*
   * Output goes to the pane's terminal whether or not that pane is on screen.
   * A session in a collapsed pane keeps running, and coming back to it must
   * show what happened while you were away rather than a gap.
   */
  /*
   * Working until the output goes quiet.
   *
   * Nothing else says when an interactive agent has finished its turn: the
   * process stays alive, so `finish` never runs, and a pane marked working
   * stayed working forever. Silence is the signal — an agent that is busy
   * animates, one waiting for the user does not.
   */
  const QUIET_MS = 2500
  const quietTimers = new Map<string, ReturnType<typeof setTimeout>>()
  const settleWhenQuiet = (paneId: string) => {
    clearTimeout(quietTimers.get(paneId))
    quietTimers.set(
      paneId,
      setTimeout(() => {
        quietTimers.delete(paneId)
        const status = wb().panes.find((pane) => pane.id === paneId)?.status
        // Only where the hook reports turns: without it silence settles the pane
        // anyway, and a prompt the screen found is not taken back on an Esc
        // that another TUI may not honour.
        const cut = hooked(paneId) && interruptEnds(activityOf.get(paneId), interruptedAt.get(paneId))
        if (status !== "working" && !(cut && status === "waiting")) return
        // Without turn hooks, a session that owes an answer is working until it answers (S14).
        // A prompt counts as work here too, so a pane waiting on a key is not offered
        // as idle: see `activityOccupiesPane`.
        const outcome = quietOutcome({
          hooked: hooked(paneId),
          busy: activityOccupiesPane(activityOf.get(paneId)?.state),
          owesAnswer: holdsForAnswer([...openRequests.values()], paneId, Date.now()),
          interrupted: cut,
        })
        // The hold has to be re-armed: it ends with time passing, and nothing
        // else would come back to look at a pane whose terminal has gone quiet.
        if (outcome === "recheck") return settleWhenQuiet(paneId)
        if (outcome === "wait") return
        if (cut) settleInterrupt(paneId)
        setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
      }, QUIET_MS),
    )
  }
  /*
   * An Esc or a Ctrl-C in a pane: the turn may be over, and only silence will say.
   *
   * Claude Code reports an interruption to no hook, so its file goes on saying
   * busy, or permission after an Esc on a prompt. The quiet timer is armed here
   * as well as by the output that follows, because a pane on a prompt is not
   * working and its output would not arm it.
   */
  const interrupted = (paneId: string) => {
    interruptedAt.set(paneId, Date.now())
    settleWhenQuiet(paneId)
  }
  /** The idle the CLI never wrote, for an interrupted turn that has gone quiet. */
  const settleInterrupt = (paneId: string) => {
    const at = interruptedAt.get(paneId)
    if (at === undefined) return
    interruptSettled.set(paneId, at)
    const idle = afterInterrupt(activityOf.get(paneId), at)
    if (idle) activityOf.set(paneId, idle)
    // An Esc on a prompt the screen found cancels it: Claude Code answers no to the tool.
    if (permissions()[paneId]) {
      permissions.forget(paneId)
      rawWindows.forget(paneId)
      if (voiceEngine.isRunning()) void voiceEngine.handlePermissionResolved(paneId)
    }
  }
  /*
   * An idle agent printing without pause has started a turn ADE did not see begin.
   *
   * Only where no hook reports turns: there the hook is the truth both ways. Not
   * for a plain terminal, whose running program is not an agent's turn and which
   * nobody sends mail to.
   */
  const noticeWorkFromOutput = (pane: Pane) => {
    // A hooked pane whose hook has said nothing yet is guessed like any other.
    if ((pane.agent ?? pane.model) === "terminal" || (hooked(pane.id) && activityOf.has(pane.id))) return
    // A turn this guess gave up (or an Esc ended) is not declared again by the next repaint: only evidence starts one.
    if (claims.quarantined(pane.id)) return
    const run = outputRun(outputRuns.get(pane.id), Date.now(), lastInputAt.get(pane.id))
    if (!outputSaysWorking(run)) {
      if (run) outputRuns.set(pane.id, run)
      else outputRuns.delete(pane.id)
      return
    }
    outputRuns.delete(pane.id)
    claims.noticed(pane.id, Date.now())
    markWorking(pane.id)
  }
  const forgetQuiet = (paneId: string) => {
    clearTimeout(quietTimers.get(paneId))
    quietTimers.delete(paneId)
  }
  /*
   * The turns only output declared, given up after `OUTPUT_CLAIM_MAX_MS`.
   *
   * Silence ends a turn, and a TUI that repaints for ever (a resumed session's spinner on a server that is idle)
   * is never silent: its pane stayed `working`, closed to mail, for as long as it lived. Run on every pass, since
   * a pane that never goes quiet never arms its own timer. A turn with evidence behind it is not touched.
   */
  const expireOutputClaims = (now: number) => {
    for (const paneId of running.keys()) {
      if (!claims.expire(paneId, now)) continue
      if (wb().panes.find((pane) => pane.id === paneId)?.status !== "working") continue
      forgetQuiet(paneId)
      setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
      appendLine(paneId, t("note.outputWorkGivenUp"), "note", "ade")
    }
  }

  /** `written` is called once the terminal has parsed the chunk, or at once when there is none: the host's flow control waits for it (RS-7). */
  const discardNotes = createDiscardNotes((paneId) => report(t("terminal.outputDiscarded"), "warning", paneId))
  onCleanup(() => discardNotes.dispose())
  const feedTerminal = (paneId: string, chunk: string, paid?: () => void) => {
    const written = () => {
      paid?.()
      unparsed.parsed(paneId)
      watchScreen(paneId)
    }
    /*
     * Nothing is written to a pane that no longer exists.
     *
     * `writeToTerminal` creates the xterm instance on demand, so a chunk
     * that arrived after `close` — and one always does, because killing a
     * process does not retract what it already wrote — resurrected a whole
     * terminal, buffer and all, for a pane with no card on screen and no
     * way to reach it. It was then never disposed, because `close` had
     * already run.
     */
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane) return paid?.()

    if (undrawnSince.has(paneId) && drawsText(chunk)) {
      undrawnSince.delete(paneId)
      if (heldBySilenceNoted.delete(paneId)) dropPaneNote(paneId, t("note.mailHeldBySilence"))
    }

    // A working agent keeps repainting (spinner, streamed text); every chunk
    // pushes back the moment the pane is declared idle again.
    if (pane.status === "working") settleWhenQuiet(paneId)
    // An interrupted pane on a prompt is not working, and still waits for its silence.
    else if (hooked(paneId) && interruptEnds(activityOf.get(paneId), interruptedAt.get(paneId))) settleWhenQuiet(paneId)
    else if (pane.status === "idle") noticeWorkFromOutput(pane)

    // Before the write: right after a key of the user's, xterm parses within the call, and calls `written` from it.
    unparsed.fed(paneId)
    // xterm refused the data (50 MB unparsed): said in the pane, not for every chunk after it.
    if (!writeToTerminal(paneId, chunk, written)) {
      unparsed.parsed(paneId)
      discardNotes.refused(paneId)
    }
    screenRequests.fed(paneId)
    if (!liveTerminals().has(paneId)) {
      setLiveTerminals((ids) => new Set(ids).add(paneId))
    }
  }

  /**
   * Adds a project to the list, by asking the system where it is.
   *
   * Adding, not replacing: the list is where the user keeps the projects they
   * work in, and picking a new one should not quietly evict the last. The
   * sessions of the project being left keep running — they have their own
   * checkouts — and its row stays in the list to go back to.
   */
  const addProject = async () => {
    const host = await getHost()
    if (!host) return
    const picked = await openProject(host)
    if (!picked) return
    const newRecents = addRecent(recents(), { root: picked.root, name: picked.name })
    setRecents(newRecents)
    localStorage.setItem("ade.recents", serializeRecents(newRecents))
    setProject(picked)
    // Same reason as switchProject: an expansion made in another project
    // narrows this one's grid to nothing.
    setWb((w) => ({ ...w, projectPath: picked.root, expandedId: undefined, focusedId: focusInProject(w, picked) }))
    setStarting(false)
  }

  /**
   * Switches to a project already on disk, by its root.
   *
   * Split out of `switchProject` for voice, which resolves a spoken project
   * name to a root of its own and must not go through
   * `runCommand("project.recent.…")`: that one rebuilds the workbench from
   * scratch, and a spoken "apri ragu e avvia due sessioni" would throw away
   * every pane of the project being left.
   */
  const switchProjectTo = async (root: string) => {
    const current = project()
    // Compared as a path: the same directory reaches this spelled both ways.
    if (current && pathEquals(current.root, root)) return
    const host = await getHost()
    if (!host) return
    if (await refuseMissingRoot(host, root)) return
    const opened = await discoverProject(host, root)
    setProject(opened)
    /*
     * The expansion belongs to the project it was made in.
     *
     * `gridPanes` keeps the panes of the open project and then, if
     * `expandedId` is set, narrows to that one — so an id left over from
     * another project narrows to nothing. The new project showed the launch
     * screen however many sessions it had running, with no visible control to
     * get out of an expansion the user could not see.
     */
    setWb((w) => ({ ...w, projectPath: opened.root, expandedId: undefined, focusedId: focusInProject(w, opened) }))
    setStarting(false)
  }

  /**
   * A saved root whose folder is gone — a recent project, a Space, the one
   * restored at start — is not opened: `git` would fail in it and the
   * sessions would start in nothing. The notice says so and offers to take it
   * off the list; nothing is removed unless the user asks. True when refused.
   */
  const refuseMissingRoot = async (
    host: Pick<NonNullable<Awaited<ReturnType<typeof getHost>>>, "exists">,
    root: string,
  ) => {
    const gone = await rootMissing(host, root)
    setMissingRoots((set) => withMissing(set, root, gone))
    if (!gone) return false
    const text = t("project.missing", root)
    report(text, "warning")
    setNoticeAction({ text, label: t("project.missing.remove"), run: () => forgetRecent(root) })
    return true
  }

  /** "Togli dall'elenco": the one way a gone project leaves the list. */
  const forgetRecent = (root: string) => {
    const next = removeRecent(recents(), root)
    setRecents(next)
    localStorage.setItem("ade.recents", serializeRecents(next))
    setMissingRoots((set) => withMissing(set, root, false))
    setNotice(undefined)
  }

  /**
   * «Togli dai progetti» on a row of the column: that one entry leaves the recents, the folder stays.
   *
   * The same check that decides whether the menu offers it runs again here, against the panes and the open project as
   * they are now: the menu can have been open for a while. Nothing is closed. The notice offers «Annulla», which puts
   * the entry back where it was; the saved list is written both ways.
   */
  const forgetSpaceRow = (id: string) => {
    const done = forgetSpace(recents(), workspaces(), id, { root: project()?.root, name: project()?.name })
    if (!done) return
    setRecents(done.recents)
    localStorage.setItem("ade.recents", serializeRecents(done.recents))
    setMissingRoots((set) => withMissing(set, done.entry.root, false))
    const text = t("sidebar.removed", done.entry.name)
    report(text, "info")
    setNoticeAction({
      text,
      label: t("sidebar.removed.undo"),
      run: () => {
        const back = restoreSpace(recents(), done.entry, done.index)
        setRecents(back)
        localStorage.setItem("ade.recents", serializeRecents(back))
        setNotice(undefined)
      },
    })
  }

  /** Switches to a project already in the list, by the name its row carries. */
  const switchProject = async (id: string) => {
    const entry = recents().find((candidate) => candidate.name === id)
    if (!entry) return
    await switchProjectTo(entry.root)
  }

  /**
   * Opens a session from its row in the sidebar.
   *
   * The row used to set `focusedId` and nothing else, so clicking a session
   * did nothing visible whenever it was not already on screen: in another
   * project, behind another section (`agent`, `chat`), or outside an
   * expansion of a different pane. Opening it means making it the thing on
   * screen — its project, the terminals section, and that session expanded —
   * the same place a new session lands.
   */
  const openSession = async (id: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === id)
    if (!pane) return
    const owner = pane.workspaceId
    if (owner && owner !== project()?.name) {
      const entry = recents().find((candidate) => candidate.name === owner)
      if (entry) await switchProjectTo(entry.root)
    }
    // The new-session form covers the grid while it is open.
    setStarting(false)
    setWb((w) => ({ ...w, view: "code", focusedId: id, expandedId: id }))
  }

  /**
   * Everything keyed by pane id, forgotten in one place.
   *
   * `close` used to clear the process, the terminal and the pane, and leave
   * seven maps holding entries for a pane that no longer exists. They grew for
   * as long as ADE stayed open.
   */
  const forgetPane = (id: string) => {
    records.forget(id)
    menuHold.forget(id)
    deliverNow.forget(id)
    setDeliverNowPanes(new Set(deliverNow.standing()))
    disagreementLoggedAt.delete(id)
    unparsed.forget(id)
    undrawnSince.delete(id)
    heldBySilenceNoted.delete(id)
    screenWaiting.delete(id)
    heldByMenuNoted.delete(id)
    heldByDialogNoted.delete(id)
    rawWindows.forget(id)
    paneClasses.delete(id)
    modeTracker.forget(id)
    forgetQuiet(id)
    screenRequests.forget(id)
    startRefusals.delete(id)
    heldByLineNoted.delete(id)
    // Per-pane bookkeeping kept in plain maps, which nothing else clears: a
    // long day of opening and closing sessions used to keep every one of them.
    lastOutputAt.delete(id)
    lastInputAt.delete(id)
    outputRuns.delete(id)
    claims.forget(id)
    usageOf.delete(id)
    paneTokens.delete(id)
    retiredTokens.delete(id)
    paneNonces.delete(id)
    formerNonces.delete(id)
    activityOf.delete(id)
    questionSeenAt.delete(id)
    workingSince.delete(id)
    interruptedAt.delete(id)
    interruptSettled.delete(id)
    pasteModes.forget(id)
    sheetWatch.forget(id)
  }

  /** The two buttons of a close question, named for what each does (UX-10). */
  const closeLabels = {
    running: () => ({ ok: t("pane.closeRunning.ok"), cancel: t("pane.closeRunning.cancel") }),
    worktree: () => ({ ok: t("pane.closeWorktree.ok"), cancel: t("pane.closeWorktree.cancel") }),
    dirty: () => ({ ok: t("editor.closeDirty.ok"), cancel: t("editor.closeDirty.cancel") }),
  }
  /** The question for a running agent; only one that can be resumed may promise its conversation is kept. */
  const closeRunningMessage = (title: string, id: string): string => {
    const pane = wb().panes.find((candidate) => candidate.id === id)
    const resumable = Boolean(pane?.agent && RESUME[pane.agent])
    return `${t("pane.closeRunning", title)}${resumable ? ` ${t("pane.closeRunning.saved")}` : ""}`
  }

  /*
   * An unsaved file is not closed without asking.
   *
   * The buffer model has always known whether there is anything to lose;
   * nothing asked it. Closing a file pane — by the X, by Ctrl+W, or by the
   * command — dropped the draft with no warning and no way back. The question
   * is the dialog plugin's, so it is answered later: `close` says whether the
   * pane went now, and it goes only on the yes (`editor/closer.ts`).
   */
  const closer = createCloser({
    unsaved: (id) => {
      const buffer = buffers()[id]
      return buffer?.dirty ? buffer.path : undefined
    },
    ask: (path) => askYesNo(t("editor.closeDirty", path), closeLabels.dirty()),
    closeNow: (id) => closeNow(id),
    exists: (id) => wb().panes.some((pane) => pane.id === id),
    running: (id) => {
      const pane = wb().panes.find((candidate) => candidate.id === id)
      return pane && running.has(id) ? pane.title || agentLabel(pane.agent ?? pane.model) : undefined
    },
    askRunning: (agent, id) => askYesNo(closeRunningMessage(agent, id), closeLabels.running()),
    hasWorktree: (id) => Boolean(wb().panes.find((candidate) => candidate.id === id)?.worktree),
    worktreeWork: async (id) => {
      const host = await getHost()
      return host ? unintegrated(host, id) : undefined
    },
    askWorktree: (reason) => askYesNo(t("pane.closeWorktree", reason), closeLabels.worktree()),
    // A second ✕ while the question is open brings it back, even from the icon.
    remind: () => void remindQuestion(),
  })
  const close =(id: string): boolean => closer.close(id)

  /*
   * A session's worktree, given back when the session closes, whichever way it closes.
   *
   * Removed (and its `ade/*` branch with it) when the work has landed and the folder is clean; kept, with the branch, when not. What was
   * decided is read now, from the pane, because the pane is gone by the time git runs. `closeTree` awaits it to report what stayed.
   */
  const reclaims = new Map<string, Promise<Reclaimed>>()
  const treeClosing = new Set<string>()
  const WORKTREE_RETRY: Retry = { times: 3, ms: 1500, wait: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)) }
  const giveBackWorktree = (pane: Pane, worktree: string) => {
    const open = project()
    const found = paneProject(pane, open, recents())
    const branch = pane.tree?.branch
    const done = (async (): Promise<Reclaimed> => {
      const host = await getHost()
      if (!host?.run) return { kind: "kept", reason: `"${pane.title}": ${worktree}` }
      const owner = found.kind === "open" ? open : await discoverProject(host, found.root).catch(() => open)
      const outcome = await reclaimWorktree(host.run, { title: pane.title, worktree, branch, root: owner?.root }, host.adeWorktreeRescue ?? noRescue, WORKTREE_RETRY)
      // The folder ADE makes beside a project for its worktrees goes with the last of them: nothing is left in it but the name.
      if (outcome.kind === "removed" && owner?.root) await host.adeContainerRemove?.(owner.root).catch(() => false)
      return outcome
    })().catch((error): Reclaimed => ({ kind: "kept", reason: `"${pane.title}": ${error instanceof Error ? error.message : String(error)}` }))
    reclaims.set(pane.id, done)
    void done.then((outcome) => {
      if (reclaims.get(pane.id) === done) reclaims.delete(pane.id)
      if (outcome.kind === "kept" && !treeClosing.has(pane.id)) toast.show(t("pane.worktreeKept", outcome.reason))
    })
  }

  const closeNow = (id: string) => {
    const closing = wb().panes.find((candidate) => candidate.id === id)
    if (closing?.worktree) giveBackWorktree(closing, closing.worktree)
    void closeSuspendedTree(running.get(id))
    running.delete(id)
    // A start still awaiting its spawn ends the process it gets back (SES-2).
    running.cancelStart(id)
    touchRunning()
    // A question the voice is asking about this pane has nobody left to answer it.
    if (questionOpen(id)) {
      permissions.forget(id)
      if (voiceEngine.isRunning()) void voiceEngine.handlePermissionResolved(id)
    }
    disposeTerminal(id)
    setLiveTerminals((ids) => {
      if (!ids.has(id)) return ids
      const next = new Set(ids)
      next.delete(id)
      return next
    })
    forgetPane(id)
    // The registry has to hear about it too, or `ui.pane.list()` keeps
    // reporting a tile the user closed and the plugin's own "already open"
    // check refuses to reopen it.
    pluginRuntime.registry.closePane(id)
    setWb((w) => closePane(w, id))
  }

  /*
   * `failed`: the host refused to start it (`onRefused`). There is no exit
   * code to show — «Uscito con ?» read as a process that ran and died — so
   * the header says what happened instead.
   */
  const finish = (id: string, code: number | null, failed?: "startFailed" | "connectFailed") => {
    running.delete(id)
    touchRunning()
    // An install pane whose installer succeeded: the agents are looked up again and the launcher opens (UX-2).
    // The agent is on the pane itself (`Pane.installFor`), so a refused first start that is retried is still followed.
    const installing = wb().panes.find((pane) => pane.id === id)?.installFor
    if (installing) {
      const watched = { agentId: installing, label: agentLabel(installing) }
      if (installExit(watched, { code, ...(failed ? { failed } : {}) })) void installFinished(id, watched)
    }
    forgetQuiet(id)
    deliverNowChanged(id, deliverNow.forget(id))
    // The note speaks of a process that may yet start: this one will not.
    if (heldBySilenceNoted.delete(id)) dropPaneNote(id, t("note.mailHeldBySilence"))
    dropHeldByDialog(id)
    // Whatever was half-written belonged to the process that has gone. Left
    // behind, it would hold mail back from the session that starts next.
    records.typed.forget(id)
    // Suspended: the exit is the one asked for, not the session ending (P1-C6).
    if (wb().panes.find((pane) => pane.id === id)?.suspended) return
    setWb((w) =>
      updatePane(w, id, {
        status: code === 0 && !failed ? "done" : "error",
        activity: failed ?? (code === 0 ? "done" : exitedActivity(code)),
      }),
    )
  }

  /**
   * The installer in an install pane ended cleanly: the agents are looked up again (the PATH reread first) and, with
   * the agent there, «Nuova sessione» opens on it. Not there: the pane says so and stays (UX-2).
   */
  const installFinished = async (paneId: string, watch: InstallWatch) => {
    const host = await getHost()
    const outcome = await watchInstall(watch, () => recheckAgents(host))
    if (outcome === "missing") {
      if (wb().panes.some((pane) => pane.id === paneId)) tellPane(paneId, t("install.stillMissing"))
      return
    }
    /*
     * The launcher takes the whole grid, so it opens only when the user is still looking at the install pane, in the
     * project it belongs to. Anywhere else a note in the pane and a toast say it is ready (audit UX-2).
     */
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    const here =
      pane !== undefined &&
      wb().view === "code" &&
      wb().focusedId === paneId &&
      paneProject(pane, project(), recents()).kind === "open"
    if (!here) {
      if (pane) tellPane(paneId, t("install.readyElsewhere", watch.label))
      toast.show(t("install.autoFoundElsewhere", watch.label))
      return
    }
    setLauncherAgent(watch.agentId)
    setStarting(true)
    toast.show(t("install.autoFound", watch.label))
  }

  /*
   * The project's file list, walked once and kept (`createProjectWalk` says how, and why a walk of the previous project
   * does not answer for this one).
   */
  const walkedEntries = createProjectWalk({
    walk: async (root) => {
      const host = await getHost()
      if (!host) return []
      const result = await walkProject({ host, root })
      return [
        ...(result.dirs ?? []).map((path) => ({ path, kind: "directory" as const })),
        ...result.files.map((path) => ({ path, kind: "file" as const })),
      ]
    },
  })

  const searchProjectFiles = async (query: string, kinds: ReadonlySet<"file" | "directory">) => {
    const host = await getHost()
    const current = project()
    if (!host || !current) return []
    const entries = await walkedEntries(current.root)
    return searchPaths([...entries], query, { root: current.root, kinds, limit: 200 })
  }

  /*
   * Opening a file makes a pane, like everything else here. A file already
   * open is focused rather than opened twice: two panes over one path would
   * let the user edit the same file against itself.
   */
  const openFile = async (path: string, line?: number) => {
    setSelectedFile(path)
    const goTo = line ? { line, at: Date.now() } : undefined

    // A model or a video is looked at, not edited as text: each opens in its panel.
    const route = routeForFile(path)
    if (route === "model") {
      openModel(path)
      return
    }
    if (route === "video") {
      openVideo(path)
      return
    }

    const existing = wb().panes.find((pane) => pane.filePath === path)
    if (existing) {
      setWb((w) => ({ ...updatePane(w, existing.id, goTo ? { fileGoTo: goTo } : {}), focusedId: existing.id }))
      return
    }

    const host = await getHost()
    if (!host?.readTextFile) return

    const id = newPaneId("f")
    setWb((w) =>
      addPane(w, {
        id,
        title: path.split(/[\\/]/).pop() ?? path,
        status: "done",
        model: "—",
        mode: "file",
        filePath: path,
        fileGoTo: goTo,
        lines: [],
        ...here(),
      }),
    )

    // An image, a font or a sound is drawn from its bytes, never read as text.
    if (!readsText(viewKind(path))) return

    bufferLoading.set(id, true)
    try {
      const read = await host.readTextFile(path)
      buffers.set(id, openBuffer({ path, text: read.text, truncated: read.truncated }))
    } catch (error) {
      // Into the pane's own state: `appendLine` wrote it to lines a file pane never shows.
      bufferError.set(id, error instanceof Error ? error.message : String(error))
      const binary = binaryFromHost(error)
      if (binary) bufferBinary.set(id, binary)
    } finally {
      bufferLoading.set(id, false)
    }
  }

  /*
   * A click on a link in a session's terminal (`terminal/links.ts`).
   *
   * A URL opens in the browser panel tied to the session, like the offers do;
   * with Ctrl, in the system browser, for the logins that do not work in the
   * panel. A path is read against the folder the session works in and opens in
   * the editor at its line.
   */
  const terminalOutsideConfirm = createOutsideConfirmationTracker()
  // The roots granted to this window, as the host writes and ade-media serves them; not the recents (D1-2).
  const projectRoots = () => grantedRoots()

  const openLink = async (paneId: string, request: LinkRequest) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    const say = (text: string) => tellPane(paneId, text)
    if (request.kind === "url") {
      if (!request.external) {
        openOwnedBrowser(request.target, { id: paneId, title: pane?.title ?? "" }, true)
        return
      }
      try {
        const { invoke } = await import("@tauri-apps/api/core")
        await invoke("ade_open_external", { url: request.target })
      } catch (error) {
        say(String(error))
      }
      return
    }
    const host = await getHost()
    await openPathLink(request.target, activityOf.get(paneId)?.cwd ?? pane?.cwd ?? project()?.root, request.line, {
      readTextFile: host?.readTextFile,
      open: openFile,
      say: (path) => say(t("pane.link.missing", path)),
      roots: projectRoots(),
      sayNote: (note) => say(note),
      confirmOutside: (path) => terminalOutsideConfirm.checkAndRecord(path),
    })
  }

  const saveFile = async (paneId: string) => {
    const buffer = buffers()[paneId]
    const host = await getHost()
    if (!buffer || !host?.writeTextFile) return
    if (saveBlockedReason(buffer)) return

    /*
     * What somebody else did to the file while it was open.
     *
     * The agents write into the project, and with sessions running in the
     * project directory rather than a checkout of their own that is the same
     * file the editor is holding. Nothing compared the two, so a save silently
     * replaced the agent's version with a copy of the file as it was when the
     * pane opened it.
     */
    if (host.readTextFile) {
      /*
       * A read that failed is not a file that did not change.
       *
       * The `.catch(() => undefined)` here undid the whole check: with
       * `onDisk` undefined the comparison below was skipped and the save
       * went ahead unasked — which is the same overwrite this block exists
       * to prevent, reached by a different route. `readTextFile` throws on
       * purpose (`host/shell.ts`), and the honest answer to "I could not
       * look" is to ask rather than to assume.
       */
      let onDisk: Awaited<ReturnType<NonNullable<typeof host.readTextFile>>> | undefined
      let unreadable: string | undefined
      try {
        onDisk = await host.readTextFile(buffer.path)
      } catch (error) {
        unreadable = error instanceof Error ? error.message : String(error)
      }

      if (unreadable !== undefined) {
        const anyway = await askYesNo(t("editor.saveUnreadable", buffer.path, String(unreadable)), {
          ok: t("editor.saveUnreadable.ok"),
          cancel: t("editor.saveUnreadable.cancel"),
        })
        if (!anyway) {
          report(t("editor.saveCancelled.unreadable", String(unreadable)), "warning")
          return
        }
      } else if (onDisk && !onDisk.truncated && toLf(onDisk.text) !== buffer.saved) {
        const overwrite = await askYesNo(t("editor.saveChanged", buffer.path), {
          ok: t("editor.saveChanged.ok"),
          cancel: t("editor.saveChanged.cancel"),
        })
        if (!overwrite) {
          report(t("editor.saveCancelled.changed"), "warning")
          return
        }
      }
    }

    // Captured before the await, so what gets written and what gets recorded
    // as written are the same string.
    const written = buffer.draft

    // The file keeps the line ending it had: the editor holds LF, the disk gets CRLF back.
    const error = await host.writeTextFile(buffer.path, withEol(written, buffer.eol))
    if (error) {
      report(t("editor.saveFailed", errorMessage(error)))
      return
    }

    /*
     * The entry as it is now, not the one captured above.
     *
     * Writing to disk is a round trip, and the user goes on typing during it.
     * Putting the captured buffer back replaced the draft with the older one —
     * the characters typed during the save were gone, the cursor jumped,
     * and the buffer was marked clean while holding text nobody had saved.
     */
    buffers.update(paneId, (now) => (now ? markSaved(now, written) : now))
  }

  /**
   * A note the user has to read: in the transcript, and over the terminal of
   * a pane that has one, where the transcript is hidden (`withPaneNotice`).
   */
  const tellPane = (id: string, text: string) => {
    appendLine(id, text, "note", "ade")
    setWb((w) => {
      const pane = w.panes.find((candidate) => candidate.id === id)
      return pane ? updatePane(w, id, { notices: withPaneNotice(pane.notices, text) }) : w
    })
  }
  const dismissNotices = (id: string) => setWb((w) => updatePane(w, id, { notices: undefined }))

  /*
   * The one write that happens thousands of times a minute, so it is the one
   * that does not rebuild the workbench.
   *
   * `produce` sets the one array that grew. Going through the pure reducers
   * instead would copy the pane, the pane list and the workbench, and then hand
   * `reconcile` the whole thing to diff. Once per chunk: see `pane-lines.ts`.
   */
  const paneLines = createLineWriter<Pane["lines"][number]>(
    (id, lines) => {
      setWbStore(
        produce((w) => {
          const pane = w.panes.find((p) => p.id === id)
          if (!pane) return
          const next = withLines(unwrap(pane.lines), lines, MAX_PANE_LINES)
          if (next) pane.lines = next
        }),
      )
      setRevision((n) => n + 1)
    },
    (id, raw) => watchForPermission(id, raw),
  )

  /*
   * `from` says who wrote the line. ADE's own notes go in the transcript like
   * the rest, but they are not the agent: read as its report, «Cerco l'ultima
   * conversazione…» became the pane's activity and stayed in its header after
   * the conversation was found and open (Verifiche, live 4). Nor is a note of
   * ADE's a question the agent is asking.
   */
  const appendLine = (
    id: string,
    text: string,
    kind: "step" | "shell" | "note" = "note",
    from: "agent" | "ade" = "agent",
  ) => {
    /*
     * What is stored is the readable form; what is inspected below is the raw
     * line.
     *
     * A permission prompt or a cost can sit inside a frame far longer than a
     * transcript line is allowed to be, so the detectors keep the whole thing
     * and only the transcript is trimmed.
     */
    const shown = cleanTranscriptLine(text)
    if (shown !== undefined) paneLines.add(id, { kind, text: shown })
    if (from === "ade") return
    paneLines.watch(id, text)

    // Agents print what they are spending in among everything else. Reading it
    // here is the only way the pane's counters are real rather than decorative.
    reports.update(id, (before) => {
      // `readReportLine` hands the same object back when the line said nothing
      // about spending, which is almost every line: comparing against it keeps
      // a pane out of the map entirely until it has something to report.
      const base = before ?? {}
      const after = readReportLine(base, text)
      return after === base ? before : after
    })
  }

  /*
   * An agent that stops to ask something looks, from the outside, exactly like
   * one that is thinking: the process is alive and the output has stopped. The
   * difference is in the last few lines, which is why the lines are read for a
   * question before they scroll away (`paneLines.watch`: in a long chunk, its tail).
   */
  const watchForPermission = (paneId: string, text: string) => {
    const pane = wb().panes.find((p) => p.id === paneId)
    if (!pane) return

    /*
     * The raw window, not the transcript.
     *
     * A window rather than the one line that just arrived, because a redrawn
     * frame is many lines and one of them cannot say whether the question is
     * still on screen. Raw, because the transcript is cleaned on the way in
     * — truncated at 400 characters and stripped of frame-only lines — and a
     * full-screen agent paints its prompt inside a frame far wider than that.
     * Reading the cleaned copy meant the detector never saw the very case it
     * exists for.
     */
    const recent = rawWindows.push(paneId, text)
    const agent = pane.agent ?? pane.model
    const pending = permissions()[paneId]
    if (pending) {
      // Still asked, perhaps with an answer more than when it was found (the «3. No» of a menu).
      const still = followPermission(pending, recent, agent)
      if (still === pending) return
      if (still) {
        permissions.set(paneId, still)
        return
      }
      permissions.forget(paneId)
      questionSeenAt.set(paneId, Date.now())
      // Answered here, by hand or by a button: the voice stops asking it (V1-bis, ALTO 3).
      if (voiceEngine.isRunning()) void voiceEngine.handlePermissionResolved(paneId)
      // The agent moved on by itself, so the pane is working again.
      setWb((w) => updatePane(w, paneId, { status: "working", activity: "running" }))
      return
    }

    const request = detectPermission(recent, agent)
    if (!request) return

    permissions.set(paneId, request)
    records.typed.update(paneId, questionOpened)
    questionSeenAt.set(paneId, Date.now())
    setWb((w) => updatePane(w, paneId, { status: "waiting", activity: "permission" }))
    if (voiceEngine.isRunning()) {
      void voiceEngine.handlePermissionRequest(paneId, permissionIdentity(request), { kind: request.kind })
    } else {
      const pane = wb().panes.find((p) => p.id === paneId)
      proactiveAlerts.notifyPermission(paneId, pane?.title ?? paneId, permissionIdentity(request), request.kind)
    }
  }

  /** Answers a pending question on the process's own stdin, where it was asked. */
  const answerPermission = (paneId: string, answer: PermissionAnswer) => {
    const session = running.get(paneId)
    if (!session) return

    /*
     * Terminated, or the agent never receives it.
     *
     * `answer.send` is the keystroke that picks the answer; `\r` is the Enter
     * that submits it. Writing the keystroke alone left it sitting unread in
     * the agent's input buffer while the two lines below cleared the request
     * and told the user the session was running again — the interface said
     * answered, the agent was still waiting.
     */
    menuEnter(paneId)
    session.write(asSubmittedLine(answer.send))
    appendLine(paneId, `> ${answerLabel(answer)}`, "shell")

    /*
     * The request is not cleared here.
     *
     * Whether the answer worked is something only the agent's next output can
     * say, and `watchForPermission` reads it: when the question stops being on
     * screen the request goes and the pane goes back to working. Clearing it
     * from this side is how ADE used to claim an answer had landed when it had
     * not — which matters most for the menus that need arrow keys rather than
     * a number, where the keystroke above genuinely does nothing.
     */
  }

  /*
   * The opening-task polls, held where a cleanup can still reach them.
   *
   * `startProcess` is async and has awaited `getHost()` and `host.spawn()`
   * before it starts one, and after an await Solid's owner is null — so the
   * `onCleanup(() => clearInterval(poll))` that used to sit next to the
   * `setInterval` was never registered and never ran. Nothing said so: the
   * call returns normally, and the interval simply outlived the surface,
   * firing every 100 ms against a workbench that no longer exists.
   *
   * Registering the cleanup synchronously, during setup, is the shape that
   * actually works; the set is what gives it something to clear.
   */
  const openingPolls = new Set<ReturnType<typeof setInterval>>()
  /** The pane each first-task poll types into, while it is alive: a task not yet typed is not work the agent has. */
  const openingPanes = new Map<ReturnType<typeof setInterval>, string>()
  const openingWaiting = (paneId: string) => [...openingPanes.values()].includes(paneId)
  const stopOpeningPoll = (poll: ReturnType<typeof setInterval>) => {
    clearInterval(poll)
    openingPolls.delete(poll)
    openingPanes.delete(poll)
  }
  onCleanup(() => {
    for (const poll of openingPolls) clearInterval(poll)
    openingPolls.clear()
    openingPanes.clear()
  })

  /**
   * Starts the process behind a pane.
   *
   * `resume` is what a restore passes: the arguments that reopen a
   * conversation the agent already has, instead of the ones that start a new
   * one. When it is given, the opening task is *not* typed — the agent is
   * being handed back its own thread, and retyping the original prompt into
   * it would ask for the whole job a second time.
   */
  /**
   * True when the agent was never made to write the conversation `resumeId`
   * names — see `ResumeRecipe.transcript`. False whenever it cannot be told:
   * an id that cannot be checked is trusted, as it was before.
   */
  // `cwd` is where the agent ran: a worktree session's transcripts are filed under the worktree, not the project.
  const conversationMissing = async (agentId: string, resumeId: string | undefined, cwd?: string) => {
    const host = await getHost()
    const root = cwd || project()?.root
    if (!resumeId || !root || !host?.homeDir || !host.exists) return false
    const home = await host.homeDir().catch(() => "")
    const path = home ? RESUME[agentId]?.transcript?.(home, root, resumeId) : undefined
    // A check that fails says nothing: the conversation is taken as there.
    if (path) return !(await host.exists(path).catch(() => true))
    // No file to look for (ragu): the CLI is asked. No answer in time, and the id is reopened as before.
    const exists = RESUME[agentId]?.exists
    const command = agentById(agentId)?.command
    if (!exists || !command) return false
    const answer = await askCli(command, exists.args(resumeId), root, (output) => exists.read(output, resumeId), {
      timeoutMs: EXISTS_MS,
    })
    return answer === "gone"
  }

  /**
   * Asking a CLI for a conversation, for the ones that refuse an invented id.
   *
   * The command prints the new conversation and then stays up — it holds the
   * CLI's background service open — so this reads until the id appears and
   * kills it, rather than waiting for an exit that is not coming.
   */
  const mints = new MintLedger()
  const mintConversation = async (agentId: string, command: string, cwd: string, title: string, paneId: string) => {
    const plan = planMint(agentId, title)
    if (!plan) return undefined
    // Past `MINT_SLOW_MS` the pane says it is still waiting; past `MINT_MS` it starts without an id.
    const label = agentById(agentId)?.label || agentId
    const timing = {
      timeoutMs: MINT_MS,
      slow: { afterMs: MINT_SLOW_MS, say: () => tellPane(paneId, t("resume.slowMint", label, MINT_SLOW_LEFT_S)) },
    }
    // How long it took and what the CLI printed first, for a slow one to be traced (`mintTrace`).
    const began = performance.now()
    let first: { ms: number; line: string } | undefined
    const read = (output: string) => {
      first ??= { ms: performance.now() - began, line: output.split("\n")[0] ?? "" }
      return plan.read(output)
    }
    return await mints.track(
      askCli(command, plan.args, cwd, read, timing).then((id) => {
        const outcome = id ? "id" : id === null ? "none" : "timeout"
        console.info(mintTrace({ agent: agentId, ms: performance.now() - began, outcome, first, title }))
        return id ?? undefined
      }),
      paneId,
    )
  }

  /**
   * The most recent conversation of `cwd` that no other pane holds and no
   * other open pane minted, asked of the CLI (`ResumeRecipe.lastHere`).
   * Undefined when there is none or the command did not answer in time.
   */
  const lastConversationHere = async (
    agentId: string,
    command: string,
    cwd: string,
    taken: ReadonlySet<string>,
    paneId: string,
  ) => {
    // The other open panes' conversations by title, a mint whose id ADE never read among them.
    const marks = wb()
      .panes.filter((pane) => pane.id !== paneId)
      .flatMap((pane) => mintMarks(pane.id))
    const plan = planLastHere(agentId, cwd, taken, marks)
    if (!plan) return undefined
    return await lastHereBesideMints(
      (read) => askCli(command, plan.args, cwd, read, { timeoutMs: LIST_MS }),
      (output, excluded) => planLastHere(agentId, cwd, excluded, marks)!.read(output),
      taken,
      mints,
      (owner) => owner !== paneId && wb().panes.some((pane) => pane.id === owner),
    )
  }

  /**
   * Runs a short CLI command under a pty until `read` finds its answer in the
   * output, then kills it (`waitForAnswer`, which says what the answers mean).
   */
  const askCli = async (
    command: string,
    args: string[],
    cwd: string,
    read: (output: string) => string | null | undefined,
    timing: { timeoutMs: number; slow?: { afterMs: number; say: () => void } },
  ): Promise<string | null | undefined> => {
    const host = await getHost()
    if (!host) return undefined
    return await waitForAnswer({
      ...timing,
      read,
      start: (onLine, onExit) =>
        host.spawn({
          command,
          args,
          cwd,
          // A terminal, like every other agent: pipes are Claude Code's alone
          // (`pty.rs`). Wide enough that no line of the printed JSON is
          // wrapped: at 80 the id was cut, and a line past 400 (a long UNC
          // folder, a long permission rule) broke the parse and lost the
          // conversation (lettura di Mimo, F8).
          cols: LIST_COLS,
          rows: 12,
          onLine: (line) => onLine(stripAnsi(line)),
          onExit,
        }),
    })
  }

  /**
   * The id in the report the pane's previous spawn left and nobody took
   * (`lastReportedId`), written onto the pane; the file is cleared once read.
   */
  const adoptLastReport = async (pane: {
    id: string
    cwd?: string
    resumeId?: string
    otherDir?: string
    linkNonce?: string
    agent?: string
  }) => {
    const nonce = pane.linkNonce
    if (!nonce) return undefined
    const host = await getHost()
    const text = (await host?.readAgentLink?.(nonce).catch(() => null)) ?? null
    if (text === null) return undefined
    await host?.clearAgentLink?.(nonce).catch(() => {})
    const id = lastReportedId(text, { pane: pane.id, nonce }, pane.resumeId, reportFamily(pane.agent ?? ""))
    if (id) {
      const report = parseReport(text)
      const elsewhere = report && pane.cwd ? followedFolder(report, pane.cwd, pane) : undefined
      setWb((w) => updatePane(w, pane.id, { resumeId: id, otherDir: elsewhere }))
    }
    return id
  }

  /**
   * Brings a session with no process back from its own pane.
   *
   * A restored session whose agent had already exited — or one that exited
   * because its resume failed — was left as a transcript with a disabled
   * input and nothing to press: the conversation was still on disk and the
   * pane had no way to reach it. Now the pane reopens it by id when it can,
   * and `line`, when the user typed one, is sent once the agent is ready.
   */
  const reopen = async (given: Pane, line?: string, claimed?: boolean) => {
    if (running.has(given.id)) return
    // One at a time: its awaits left room for a second one to start the same pane twice (ALTO 3).
    await reopening.run(given.id, () => reopenPane(given, line, claimed))
  }

  const reopenPane = async (given: Pane, line?: string, claimed?: boolean) => {
    const agentId = given.agent ?? given.model
    // A sign-in runs its sign-in again: the bare agent would start a session, on the default model.
    const restart = restartOf(given)
    if (restart.kind === "signIn") return startProcess(given.id, agentId, "", undefined, [...restart.extra])
    const reported = await adoptLastReport(given)
    let pane = reported ? { ...given, resumeId: reported } : given
    // Another open pane holds this conversation (ripristino review, point 1): it stays there.
    const holder = pane.resumeId
      ? wb().panes.find(
          (other) =>
            other.id !== pane.id && (other.agent ?? other.model) === agentId && other.resumeId === pane.resumeId,
        )
      : undefined
    if (holder) {
      pane = { ...pane, resumeId: undefined }
      setWb((w) => updatePane(w, pane.id, { resumeId: undefined }))
      tellPane(pane.id, t("resume.shared", holder.title))
    }
    const missing = await conversationMissing(agentId, pane.resumeId, pane.cwd)
    const plan = planResume({
      agentId,
      ...(pane.resumeId ? { resumeId: pane.resumeId } : {}),
      // "The most recent one here" unless another pane of this folder may be
      // in it: per folder, and for ragu only a pane without an id of its own.
      lastTaken: lastTakenFor(pane, wb().panes) || Boolean(claimed),
      missing,
    })
    // A `here` plan may start a new conversation, which then gets the task; a found one is not typed into.
    const text = line?.trim() ? line : plan.kind === "fresh" || plan.kind === "here" ? (pane.task ?? "") : ""
    await startProcess(pane.id, agentId, text, plan, undefined, Boolean(line?.trim()))
  }

  /*
   * Suspending a Claude session at rest (P1-C6): its processes are closed, the
   * pane keeps its place and its text, and "Riprendi" reopens the conversation.
   */
  const suspendContext = (pane: Pane, conversationMissing: boolean): SuspendContext => ({
    running: running.has(pane.id),
    conversationMissing,
    permission: questionOpen(pane.id),
    openRequests: openRequests.values(),
    heldLines,
    typing: lineBegun(pane.id),
  })

  /**
   * The button's and the palette's answer. Whether the conversation is on disk
   * is asked on the disk, so only at the click: here it is taken as there.
   */
  const suspendCheckFor = (paneId: string): SuspendCheck | undefined => {
    // Read so the answer follows a process starting or ending, and the mail queues.
    runningTick()
    mailWaiting()
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane || !offersSuspend(pane)) return undefined
    return canSuspend(pane, suspendContext(pane, false))
  }

  const suspendSession = async (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane || !offersSuspend(pane)) return
    const refuse = (check: SuspendCheck) => {
      if (!check.ok) tellPane(paneId, t("note.suspendRefused", t(SUSPEND_REASON[check.reason])))
    }
    const missing = await conversationMissing(pane.agent ?? pane.model, pane.resumeId, pane.cwd)
    const first = canSuspend(pane, suspendContext(pane, missing))
    if (!first.ok) return refuse(first)
    /*
     * The mark first, so a message arriving from here on is queued rather than
     * typed; then the same check again, since one may have come in while the
     * disk was asked; only then the kill. A check that fails now takes the
     * mark back and closes nothing.
     */
    setWb((w) => updatePane(w, paneId, { suspended: true }))
    const marked = wb().panes.find((candidate) => candidate.id === paneId)
    const again = marked ? canSuspend({ ...marked, suspended: undefined }, suspendContext(marked, missing)) : first
    if (!marked || !again.ok) {
      setWb((w) => updatePane(w, paneId, { suspended: undefined }))
      return refuse(again)
    }
    // The whole tree, MCP servers included, and waited for: a pane saying "Sospesa" has nothing left running.
    const closed = await stopForSuspend(paneId, running, touchRunning)
    if (!closed) {
      // Tracked again, so the mark goes; but deaf (see `stopForSuspend`), so the note asks for the pane to be closed and reopened.
      setWb((w) => updatePane(w, paneId, { suspended: undefined }))
      saveSuspendedMail()
      tellPane(paneId, t("note.suspendKillFailed"))
      return
    }
    forgetQuiet(paneId)
    setWb((w) => updatePane(w, paneId, { activity: "suspended" }))
    appendLine(paneId, t("note.suspended"), "note", "ade")
  }

  /**
   * "Riprendi": the same conversation by its id (`reopen`), then the mark goes
   * and the queued mail is typed in the order it came, as held lines are, once
   * the session is free. A session that does not start stays suspended, its
   * mail with it.
   */
  const resumeSession = async (paneId: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === paneId)
    if (!pane?.suspended) return
    await reopen(pane)
    if (!running.has(paneId)) {
      tellPane(paneId, t("note.resumeFailed"))
      return
    }
    setWb((w) => updatePane(w, paneId, { suspended: undefined }))
    saveSuspendedMail()
  }

  /*
   * The sidebar row menu's verbs: the same functions the palette and the pane's
   * own buttons reach, called from the row the pointer is on.
   *
   * Two of them need a step the palette does not. Renaming goes through the
   * DOM (`requestRename`), so a session with no pane on screen has nothing to
   * ask — it is opened first and asked again a frame later, when its pane is
   * there. Closing every session of a project is `closeAll`, which the tray's
   * "chiudi sessioni" already uses, given the ids of that one project.
   */
  const renameSession = async (id: string) => {
    if (requestRename(id)) return
    await openSession(id)
    requestAnimationFrame(() => void requestRename(id))
  }

  const restartSession = (id: string) => {
    const pane = wb().panes.find((candidate) => candidate.id === id)
    if (pane) void reopen(pane)
  }

  const closeProjectSessions = async (workspaceId: string) => {
    const workspace = workspaces().find((candidate) => candidate.id === workspaceId)
    // An agent of the project may be at work: the tray's own "close sessions"
    // goes through closeAll bare too, but this one comes from a menu the user
    // reached without seeing the panes (review sidebar-clic, ALTO 1).
    await closer.closeAll(workspace?.sessions.map((session) => session.id) ?? [], { confirmRunning: true })
  }

  /**
   * The project a pane's process runs in: its own, not whichever is open.
   *
   * Panes of every project stay in the workbench and keep talking to each
   * other, so a session of a project that is not on screen — restarted, or
   * spawned by one of its agents — has to start in its own root. Found by
   * the folder the pane keeps, or by name for a pane saved before it kept one;
   * the open one when the pane's is unknown. See `pane-project.ts`.
   */
  const projectOfPane = async (
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    paneId: string,
  ): Promise<Project | undefined> => {
    const open = project()
    const found = paneProject(
      wb().panes.find((pane) => pane.id === paneId),
      open,
      recents(),
    )
    if (found.kind === "open") return open
    return discoverProject(host, found.root).catch(() => open)
  }

  const startProcess = async (
    paneId: string,
    agentId: string,
    task: string,
    resume?: ResumePlan,
    /*
     * Arguments this particular session needs, on top of whatever opening the
     * agent's own plan asks for.
     *
     * Used by the bot section, where a session is `ragu --agent <name>`: the
     * bot *is* those two arguments, and starting the CLI bare would open a
     * plain session that has never heard of it.
     */
    extra?: readonly string[],
    /** Type `task` even into a resumed conversation: the user just wrote it. */
    typeIntoResumed = false,
  ) => {
    // First of all: closing the pane, or starting it again, takes it away (`RunningSessions.adopt`).
    const start = running.beginStart(paneId)
    startRefusals.delete(paneId)
    const agent = agentById(agentId)
    // An app's pane is its server's console: a task typed there is a line the server does not read.
    if (agent?.kind === "app") task = ""
    const host = await getHost()
    /*
     * The request this session was spawned for, if any: registered right after `addAgent` returns, before this await
     * resumes. Taken now, and not when the opening poll starts, so a request cancelled during the awaits below still
     * reads as gone (`openingDropReason`).
     */
    const spawnId = [...openRequests.values()].find((other) => other.kind === "spawn" && other.to === paneId)?.id
    /*
     * Its folder gone (a project removed, a worktree cleaned up): not started
     * somewhere else, and not left to die starting. The pane says which folder
     * and offers to be closed.
     */
    const gone = host
      ? await goneFolder(
          wb().panes.find((pane) => pane.id === paneId),
          project(),
          recents(),
          (path) => rootMissing(host, path),
        )
      : undefined
    if (gone) {
      setWb((w) => updatePane(w, paneId, { status: "error", activity: "folderGone", gone }))
      appendLine(paneId, t("project.missing", gone), "note", "ade")
      startRefusals.set(paneId, t("project.missing", gone))
      return
    }
    if (wb().panes.some((pane) => pane.id === paneId && pane.gone))
      setWb((w) => updatePane(w, paneId, { gone: undefined }))
    const p = host ? await projectOfPane(host, paneId) : undefined
    /*
     * A pane for an agent that is not in the catalogue (none was chosen, or it was removed): said, not left on «Pronta»
     * for ever with nothing behind it (audit UX-1). Retrying cannot help, so the note says to close it.
     */
    if (!agent) {
      setWb((w) => updatePane(w, paneId, { status: "error", activity: "startFailed" }))
      tellPane(paneId, t("pane.noAgent"))
      return
    }
    if (!agent.command || !host || !p) return
    if (p.remote) return startRemoteProcess(paneId, agentId, agent.command, task, p.remote, host, start)

    /*
     * The conversation id is chosen here, before the agent exists.
     *
     * Only some CLIs accept one — `resume.ts` has the table — and for those
     * it is the difference between coming back to the session and starting
     * an identical-looking new one. Recorded on the pane in the same breath,
     * because a pane that is running under an id ADE did not write down is
     * a session that cannot be resumed and looks like one that can.
     */
    let resumed = resume?.kind === "resume"
    let opening: { args: string[]; resumeId?: string } =
      resume?.kind === "resume"
        ? { args: resume.args }
        : planStart(agentId, resume?.kind === "fresh" ? resume.resumeId : undefined)
    /*
     * The `ade-msg` notice first: `codex -c …` has to precede a `resume`
     * subcommand, and for the rest the order does not matter. The shell has
     * no instructions to extend and gets nothing. See `session-new/intro.ts`.
     */
    /*
     * A spawned session keeps what it was spawned with: its worktree is its
     * directory, and its `--model` (or agy's `--add-dir`) comes back on every
     * restart. Before the opening, like the notice, so a `resume` subcommand
     * still comes after the flags.
     */
    let launched = wb().panes.find((pane) => pane.id === paneId)
    const workDir = launched?.worktree || p.root

    /*
     * And the id asked of the CLI, when that is the only way to have one.
     *
     * Before the real session starts, so it can be started *as* that
     * conversation: ragu's `--session` continues one, it does not open one.
     * When the ask fails the session still starts — just without a
     * conversation ADE can name, which the pane then says out loud rather
     * than discovering at the next restart.
     */
    const recipe = RESUME[agentId]
    /*
     * "The most recent conversation here", asked of the CLI for this folder
     * rather than left to its `--continue`, which for ragu is the whole
     * repository's latest: another worktree's conversation. The ids other
     * panes hold are left out. None found: a new one, asked for below.
     */
    if (resume?.kind === "here" && recipe?.byId) {
      appendLine(paneId, t("resume.lookingHere", agent.label || agentId), "note", "ade")
      const taken = new Set(
        wb()
          .panes.filter((pane) => pane.id !== paneId && pane.resumeId)
          .map((pane) => pane.resumeId as string),
      )
      const found = await lastConversationHere(agentId, agent.command, workDir, taken, paneId)
      if (found) {
        opening = { args: recipe.byId(found), resumeId: found }
        resumed = true
      } else tellPane(paneId, t("resume.noneHere", agent.label || agentId))
    }
    /*
     * A conversation the CLI no longer has (deleted from ragu): not reopened,
     * which failed on the raw NotFoundError, and not kept, or every restart
     * would ask for it again. The pane starts a new one and says so.
     */
    const conversationGone = resume?.kind === "fresh" && resume.gone === true && launched?.resumeId !== undefined
    if (conversationGone) {
      setWb((w) => updatePane(w, paneId, { resumeId: undefined }))
      tellPane(paneId, t("resume.gone", agent.label || agentId))
    }
    if (!resumed && !opening.resumeId && launched?.resumeId && !conversationGone && recipe?.byId) {
      // Already has one: a restart reopens it. Minting here is what made the
      // pane lose its conversation on the second start.
      opening = { args: recipe.byId(launched.resumeId), resumeId: launched.resumeId }
    } else if (!resumed && !opening.resumeId && recipe?.mint) {
      /*
       * A title that tells the conversations apart inside the CLI, where they
       * are listed together: panes are often all called "Sessione 1 — ragu".
       */
      const title = `${launched?.title || agent.label || agentId}${mintMark(paneId)}`
      appendLine(paneId, t("resume.asking", agent.label || agentId), "note", "ade")
      const minted = await mintConversation(agentId, agent.command, workDir, title, paneId)
      if (minted && recipe.byId) opening = { args: recipe.byId(minted), resumeId: minted }
      else tellPane(paneId, t("resume.noMint", agent.label || agentId))
    }

    /*
     * Started again during the asks above (a quick `relaunch --fresh`): what follows writes the pane's conversation
     * id, hook nonce and status, and clears its per-pane records, which by now are the newer session's (review, NB1).
     */
    if (!running.starting(paneId, start)) return

    if (agentId === "opencode" && modelIn(launched?.spawnArgs ?? [])) {
      const version = await opencodeVersion(host)
      if (!running.starting(paneId, start)) return
      if (shouldDropOpencodeModel(agentId, launched?.spawnArgs, version)) {
        const cleaned = withoutModel(launched?.spawnArgs ?? [])
        setWb((w) => updatePane(w, paneId, { spawnArgs: cleaned }))
        if (launched) launched = { ...launched, spawnArgs: cleaned }
        tellPane(paneId, t("note.opencodeModelDropped"))
      }
    }

    const paneTitle = wb().panes.find((pane) => pane.id === paneId)?.title ?? agent.label ?? agentId
    // The pane's own arguments on every start, the first and each restart (`start-args.ts`).
    const extraArgs = startArgsFor(agentId, launched, {
      title: paneTitle,
      opening: opening.args,
      ...(extra ? { extra } : {}),
    })
    const mintedId = opening.resumeId
    const openedId = openedConversation(resume, mintedId, launched?.resumeId)

    /*
     * What ADE can promise about this session coming back, said once, here.
     *
     * A pane that cannot be reopened by id looks exactly like one that can
     * until the day ADE is restarted — which is the bug this was written for:
     * two ragu sessions in one directory, and the second one came back as a
     * new conversation with the old title.
     */
    const others = wb().panes.some(
      (pane) => pane.id !== paneId && (pane.agent ?? pane.model) === agentId && sameFolder(pane.cwd || p.root, workDir),
    )
    /*
     * Said only where there is something to say: "the most recent one here" is
     * what these CLIs have always done and it is usually right, so announcing
     * it on every start of codex, agy or opencode would be noise. Two panes in
     * one directory is the case that is not right, and that one is said.
     */
    const promise = resumePromise({ agentId, ...(mintedId ? { resumeId: mintedId } : {}), sharedDirectory: others })
    if (lostConversation(agentId, promise, resumed)) tellPane(paneId, t("resume.none"))
    // Reopening a conversation of another folder, followed from ragu's shared tabs: said again.
    if (resumed && launched?.otherDir && openedId !== undefined && openedId === launched.resumeId) {
      tellPane(paneId, t("resume.otherFolder", launched.otherDir))
    }

    /*
     * And the other direction: the CLI telling ADE which conversation it
     * opened.
     *
     * For codex there is no flag to pin an id, so this is the only way a pane
     * can be brought back to its own thread rather than to whatever codex
     * used last. For Claude Code it covers what the flag cannot: a
     * conversation the user resumed or cleared from inside the CLI has a new
     * id, and the pane would otherwise still be carrying the one ADE minted.
     *
     * Only when the user has installed the hook — see the settings panel.
     * Without it the variables are not set, and nothing changes.
     */
    // Prime and pi need nothing installed: their reporter comes with the spawn (`takesActivityExtension`).
    const linked = (hookStates()[agentId]?.installed ?? false) || takesActivityExtension(agentId)
    const nonce = linked ? newNonce() : undefined
    // Kept per pane so turn activity can be read for as long as this spawn lives.
    if (nonce) paneNonces.set(paneId, nonce)
    else paneNonces.delete(paneId)
    // A new process owes nothing to what the last one printed: no claim, no quarantine.
    claims.forget(paneId)
    // Nor a turn: until the first line goes, a pane still starting says `working` with none going (`turnKnown`).
    workingSince.delete(paneId)
    // The previous spawn's, saved with the pane: its worker may still be the one writing (MEDIO 1).
    const formerNonce = wb().panes.find((pane) => pane.id === paneId)?.linkNonce
    if (nonce && formerNonce && formerNonce !== nonce && takesActivityExtension(agentId)) {
      formerNonces.set(paneId, formerNonce)
    } else formerNonces.delete(paneId)
    activityOf.delete(paneId)
    pasteModes.forget(paneId)
    let spawned: SpawnedSession | undefined
    // The host refused to start it: said by `onRefused`, then the exit that follows.
    let refused = false
    // Closed or started again while it was starting: its exit is not the pane's (SES-2).
    let superseded = false

    /*
     * The project itself, not a worktree cut for the session.
     *
     * Every session used to be provisioned onto its own branch in its own
     * checkout, which meant opening a terminal put you somewhere that was not
     * the project you opened: a different path, a branch you did not ask for,
     * and your own work invisible from it. Branching is the user's decision and
     * they make it in the terminal like anywhere else. The worktree board still
     * lists and integrates the trees that exist — it just stops making them.
     */
    const starting = startingState({ task, resumed, typeIntoResumed })
    try {
      setWb((w) =>
        updatePane(w, paneId, {
          cwd: workDir,
          tree:
            launched?.worktree && launched.tree
              ? launched.tree
              : p.branch
                ? { branch: p.branch, fidelity: "project" }
                : undefined,
          status: starting.status,
          activity: starting.activity,
          // Saved, so the next start can read what this spawn reported last.
          linkNonce: nonce,
          // Another conversation than the one followed: its folder no longer applies.
          ...(openedId !== launched?.resumeId ? { otherDir: undefined } : {}),
          // A fresh start drops an id whose conversation is gone, so the pane
          // stops promising to reopen it.
          ...(mintedId ? { resumeId: mintedId } : resume?.kind === "fresh" ? { resumeId: undefined } : {}),
        }),
      )

      appendLine(paneId, `${workDir}> ${[agent.command, ...displayArgs(extraArgs)].join(" ")}`, "shell")

      /*
       * The keys chosen for this agent in Impostazioni › Chiavi API, by name,
       * read from the index alone; the host checks them again against the
       * command. The transcript says which variables were set, never what
       * they hold, and says so when the keys could not be read.
       */
      let secretNames: string[] = []
      if (host.assignedSecrets) {
        try {
          const assigned = await host.assignedSecrets(agent.command)
          secretNames = assigned.map((key) => key.name)
          if (assigned.length > 0)
            appendLine(paneId, t("keys.passed", assigned.map((key) => key.env).join(", ")), "note", "ade")
        } catch (failure) {
          tellPane(paneId, t("keys.unread", failure instanceof Error ? failure.message : String(failure)))
        }
      }

      /*
       * Started bare, the way the user would start it in their own terminal.
       *
       * No per-agent one-shot arguments any more: those turned every session
       * into a single question with no way to ask a second one, and for Claude
       * Code the argument-free form was not even reachable — without a terminal
       * it switched itself into `--print` and exited before the pane had drawn.
       * With a pty there is nothing to work around: whatever the agent does when
       * you run it yourself is what it does here.
       */
      /*
       * When the CLI first drew something, and when it last wrote.
       *
       * Both are needed to know the screen is drawn: the first text says the
       * program is up, the gap since the last byte says it has stopped
       * repainting. See `decideOpening` and `bytesAfter`.
       */
      let openingBytes: OpeningBytes = {}

      // Closed, or started again, during the awaits above: nothing to spawn.
      if (!running.starting(paneId, start)) return

      // A restart reuses the pane's terminal; the new process starts at 1;1.
      startOnCleanScreen(paneId)
      discardNotes.started(paneId)
      modeTracker.forget(paneId)
      menuHold.forget(paneId)
      newProcessOnPane(paneId)
      undrawnSince.set(paneId, Date.now())
      if (heldBySilenceNoted.delete(paneId)) dropPaneNote(paneId, t("note.mailHeldBySilence"))
      dropHeldByMenu(paneId)
      dropHeldByDialog(paneId)
      dropPaneNote(paneId, t("task.heldByMenu"))
      dropPaneNote(paneId, t("task.heldByDialog"))
      dropPaneNote(paneId, t("task.notSent"))
      paneClasses.delete(paneId)
      // A conversation reopened is drawn again, requests and all: those were acted on.
      screenRequests.start(
        paneId,
        resumed || (launched?.resumeId !== undefined && opening.resumeId === launched.resumeId),
      )
      // Born at the pane's size, not the host's 120x30 (S77); undefined for a pane not yet fitted.
      const bornAt = ptySize(paneId)
      const paneToken = await freshPaneToken(host, paneId)
      const session = await host.spawn({
        ...bornAt,
        command: agent.command,
        args: extraArgs,
        cwd: workDir,
        onData: (chunk, written) => {
          const now = Date.now()
          openingBytes = bytesAfter(openingBytes, chunk, now)
          lastOutputAt.set(paneId, now)
          pasteModes.note(paneId, chunk)
          // The mode bar is repainted on every Shift+Tab, in a chunk with no newline: read from the raw bytes, the last one seen is the pane's class (native mail is picked on it).
          if (agentId === "claude-code") {
            const seen = modeTracker.push(paneId, chunk)
            if (seen) paneClasses.set(paneId, seen)
          }

          feedTerminal(paneId, chunk, written)
          // The terminal answers the host when it has written the chunk (RS-7).
          return true
        },
        linesTogether: paneLines.together,
        onLine: (line, stream) => {
          appendLine(paneId, line, stream === "err" ? "note" : "step")
          /*
           * The same line the transcript got, read once more for a request
           * addressed to a panel.
           *
           * `onLine` is already where every line is inspected — it is how a
           * permission prompt is noticed — so this costs one more parse on a
           * line that has already been split, and it is the only channel that
           * works with every CLI ADE runs: they read keystrokes and write
           * text, and this is text.
           */
          // Only from an agent: a terminal's output is the user's own, and may be anything (`acceptsRequests`).
          // Not from a screen drawn with the cursor: those lines are the screen's words run together, and its requests are read from the screen (`screenRequests`).
          if (acceptsRequests(agentId) && !onAlternateScreen(paneId)) void handlePanelRequest(paneId, line)
          noticeDevServer(paneId, line)
        },
        /*
         * Only this spawn's exit ends the pane. A relaunch kills the old process
         * and starts the new one at once, and the old one's exit arriving later
         * must not mark the new session finished.
         */
        onExit: (code) => {
          if (superseded) return
          if (!running.has(paneId) || running.get(paneId) === spawned)
            finish(paneId, code, refused ? "startFailed" : undefined)
        },
        // Over the terminal: a pane started again keeps the old one live, and the transcript hidden.
        onRefused: (reason) => {
          refused = true
          tellPane(paneId, startFailureText(reason, agent))
          startRefusals.set(paneId, reason)
        },
        ...(nonce ? { link: { pane: paneId, nonce } } : {}),
        pane: paneId,
        paneToken,
        ...(secretNames.length > 0 ? { secrets: secretNames } : {}),
      })

      /*
       * Closed, or started again, while the spawn was on its way (SES-2): the
       * process is ended with what it started, never adopted by a pane that is
       * gone, where nothing could reach it and the opening task was typed in.
       */
      if (!wb().panes.some((pane) => pane.id === paneId)) running.cancelStart(paneId)
      if (!running.adopt(paneId, start, session, refused)) {
        superseded = true
        return
      }
      spawned = countingLines(session, () => linesSent.set(paneId, (linesSent.get(paneId) ?? 0) + 1))
      stampingInput(session, () => lastInputAt.set(paneId, Date.now()))
      touchRunning()
      resyncSize(paneId, session, bornAt)

      /*
       * Learning the id from the CLI's own record, for the ones that keep one.
       *
       * agy takes no id up front and has no hook ADE installs, but it writes
       * the latest conversation per directory to a file. What it said before
       * this session started is not ours; an id that shows up afterwards is,
       * unless another pane already holds it. Without this a restored agy
       * pane had nothing to ask for and came back as a new conversation.
       */
      const latest = RESUME[agentId]?.latest
      if (latest && !mintedId && host.homeDir && host.readTextFile) {
        const readText = host.readTextFile
        const home = await host.homeDir().catch(() => "")
        const readLatest = async () =>
          home
            ? latest.read((await readText(latest.path(home), 1_000_000).catch(() => undefined))?.text ?? "", workDir)
            : undefined
        const before = await readLatest()
        const poll = setInterval(async () => {
          if (running.get(paneId) !== session) {
            stopOpeningPoll(poll)
            return
          }
          const id = await readLatest()
          if (!id || id === before) return
          const panes = wb().panes
          if (panes.some((pane) => pane.id !== paneId && pane.resumeId === id)) return
          if (panes.find((pane) => pane.id === paneId)?.resumeId === id) return
          setWb((w) => updatePane(w, paneId, { resumeId: id }))
          // Up to 1 MB read per pass, for the life of the session: often enough
          // to catch a new conversation, not so often that it is the busiest
          // thing an idle agy pane does.
        }, 10_000)
        openingPolls.add(poll)
      }

      /*
       * Wait for the hook to say who the agent turned out to be.
       *
       * Not awaited: the session is live and the user is typing into it well
       * before the CLI reaches its own `SessionStart`, and there is nothing
       * to show for the wait. If it never answers the pane keeps whatever id
       * ADE minted, or none, which is exactly the behaviour without a hook.
       *
       * The pane is looked up again when the answer lands rather than
       * captured: by then it may have been closed, or restarted into a
       * different session, and writing an id onto a pane that has moved on
       * is worse than not writing one.
       */
      if (nonce) {
        // And after it: a `/resume` or `/clear` inside the CLI moves the pane too.
        const family = reportFamily(agentId)
        void followReports({
          pane: paneId,
          nonce,
          ...(family ? { family } : {}),
          read: (n) => host.readAgentLink?.(n) ?? Promise.resolve(null),
          clear: async (n) => {
            await host.clearAgentLink?.(n)
          },
          cancelled: () => running.get(paneId) !== session,
          linesSent: () => linesSent.get(paneId) ?? 0,
          onReport: (report) => {
            if (running.get(paneId) !== session) return
            const elsewhere = otherFolder(report, workDir)
            // Kept with the pane, so a restore says it again (ripristino review, BASSO 2); a report without its folder keeps what was known.
            const followed = wb().panes.find((pane) => pane.id === paneId)
            setWb((w) =>
              updatePane(w, paneId, {
                resumeId: report.sessionId,
                otherDir: followedFolder(report, workDir, followed ?? {}),
              }),
            )
            // Followed all the same, since the TUI does show it; but only one of the two can reopen it.
            const holder = wb().panes.find(
              (other) =>
                other.id !== paneId && (other.agent ?? other.model) === agentId && other.resumeId === report.sessionId,
            )
            if (holder) tellPane(paneId, t("resume.alsoOpen", holder.title))
            if (elsewhere) tellPane(paneId, t("resume.otherFolder", elsewhere))
          },
        })
      }

      /*
       * An opening task is typed in, not passed as an argument. It is the same
       * keystrokes the user would have made, so it works identically for all
       * eleven CLIs and leaves the session live afterwards — which a one-shot
       * flag never did.
       *
       * When to type it was a fixed 900 ms after spawn, and that was wrong for
       * most of the catalogue: five of the nine installed agents need longer
       * than that just to print their version. The text landed in a buffer
       * nobody was reading, or its Enter answered the CLI's own first question.
       * Now the session is polled until the output has actually settled, and
       * never typed into while a permission prompt is standing.
       */
      // Not typed when the session was resumed: the agent already has the
      // thread, and sending the original prompt again would ask for the whole
      // job a second time.
      if (starting.typesTask) {
        const startedAt = Date.now()
        // A folder-trust dialog in front of the task: answered or pointed out once (`openingTrust`).
        let trustHandled = false
        // A menu in front of the task: said once, here and to whoever asked for the task. Its last moment on the screen
        // is where the wait for a drawn screen starts again: what comes after an answer is still being drawn.
        let menuTold = false
        // The words the pane was given: a question and a dialog of ragu's are got past differently.
        let menuNote = t("task.heldByMenu")
        // One line to the sender, however many questions the opening asks: each is a turn it pays for.
        let senderHeard = false
        let silenceTold = false
        let menuAt: number | undefined
        // The agent's box, where ADE knows it: read at most four times a second, and steady before the task goes.
        let box: ComposerState | undefined
        let boxReadAt = 0
        let readySince: number | undefined
        let trustSeen = false
        const ownWorktree = launched?.worktree !== undefined && sameFolder(workDir, launched.worktree)
        const poll = setInterval(() => {
          /*
           * The pane was closed, the process died, or a relaunch put another
           * session in its place (SES-4): this task, and these byte times,
           * belong to the spawn that is gone.
           */
          if (running.get(paneId) !== session) {
            stopOpeningPoll(poll)
            // The session they spoke of has gone.
            if (menuTold) dropPaneNote(paneId, menuNote)
            if (silenceTold) dropPaneNote(paneId, t("task.notSent"))
            if (trustSeen) dropPaneNote(paneId, t("task.confirmTrust"))
            dropHeldByDialog(paneId)
            // Closed with its task: «No, exit» on a trust dialog, or anything else. Said, in the pane and to whoever asked.
            if (running.get(paneId) === undefined && !running.relaunching(paneId) && paneExists(paneId)) {
              tellPane(paneId, t(trustSeen ? "task.exitedOnTrust" : "task.exitedUnsent"))
              const asked = [...openRequests.values()].find((other) => other.kind === "spawn" && other.to === paneId)
              if (asked) {
                const reader = mailPanes().find((pane) => pane.id === paneId)
                tellSender(asked.from, formatExitedUnsent(asked.id, reader, trustSeen), { lost: true })
                // Nothing will answer it now: `ade-msg wait` stops saying it is starting.
                const said = formatExitedUnsent(asked.id, reader, trustSeen)
                void getHost().then((host) => {
                  if (host) void settle(host, asked.id, said)
                })
              }
            }
            return
          }
          /*
           * Not wanted any more, and so not typed, whatever the screen says: the user has sent a line in this pane since it
           * started (the box can read ready in the middle of their own turn), or the request this opening carries is closed.
           * First of all, before the trust dialog's Enter: nothing is written into a session that has moved on without it.
           */
          const dropFields = {
            userSpoke: (userSpokeAt.get(paneId) ?? 0) >= startedAt,
            requestGone: spawnId !== undefined && !openRequests.has(spawnId),
          }
          // The one tested function decides; the reason only words what is said.
          if (decideOpening({ startedAt, now: Date.now(), permissionPending: false, ...dropFields }) === "drop") {
            const dropReason = openingDropReason(dropFields)
            // Gone for good: a restart of ADE or «Riprendi» would type it again from the pane's saved task.
            setWb((w) => updatePane(w, paneId, { task: "" }))
            if (menuTold) dropPaneNote(paneId, menuNote)
            if (silenceTold) dropPaneNote(paneId, t("task.notSent"))
            if (trustSeen) dropPaneNote(paneId, t("task.confirmTrust"))
            dropHeldByDialog(paneId)
            stopOpeningPoll(poll)
            tellPane(paneId, t(dropReason === "user" ? "task.droppedUser" : "task.droppedRequest"))
            // Their turn is theirs, and a window still on screen is the pane's state: «Disponibile» only over a quiet screen.
            if (dropReason === "request" && !trustSeen && !menuTold && !questionOpen(paneId))
              setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
            const open = spawnId !== undefined ? openRequests.get(spawnId) : undefined
            if (open) {
              // Still open and nothing will answer it: its sender hears why, and `ade-msg wait` stops waiting.
              const reader = mailPanes().find((pane) => pane.id === paneId)
              const said = formatOpeningDropped(open.id, reader)
              tellSender(open.from, said, { lost: true })
              void getHost().then((host) => {
                if (host) void settle(host, open.id, said)
              })
            }
            return
          }
          // It has written something, whatever that is: a menu drawn first has a note of its own.
          if (silenceTold && openingBytes.firstByteAt !== undefined) {
            silenceTold = false
            dropPaneNote(paneId, t("task.notSent"))
          }

          // Read once the screen is drawn: a dialog read half painted has no cursor yet. A ticking row never goes quiet.
          const drawn = screenDrawn(openingBytes, Date.now())
          const trust =
            !trustHandled && drawn && hasTerminal(paneId)
              ? folderTrust(bottomRows(getTerminal(paneId).terminal), agentId)
              : undefined
          if (trust) {
            trustHandled = true
            trustSeen = true
            // Answered here: nobody has anything to be told about the dialog while the CLI redraws.
            menuTold = openingTrust(trust, ownWorktree) === "accept"
            if (openingTrust(trust, ownWorktree) === "accept") {
              session.write("\r")
              appendLine(paneId, t("task.trustAccepted"), "note", "ade")
            } else tellPane(paneId, t("task.confirmTrust"))
            // The dialog is still on screen until the CLI redraws: the next pass reads it again.
            return
          }

          const pollAt = Date.now()
          const boxRead = pollAt - boxReadAt >= BOX_READ_MS
          if (boxRead) {
            box = composerNow(paneId)
            boxReadAt = pollAt
            readySince = box === "ready" ? (readySince ?? pollAt) : undefined
          }
          // An empty box says no menu waits, whatever the screen's words.
          const asked = box !== "ready" && questionOpen(paneId)
          const request = [...openRequests.values()].find(
            (candidate) => candidate.kind === "spawn" && candidate.to === paneId,
          )
          // A box that showed for a moment before something else opened is not ready: it has to stay.
          const boxHolds =
            box !== undefined &&
            !(readySince !== undefined && pollAt - readySince >= OPENING_SETTLE_MS) &&
            !(deliverNow.armed(paneId, pollAt) && !asked)
          if (boxRead && boxHolds && !asked && box !== "ready") noteMailHeld(paneId, request?.from, true)
          if (asked) {
            menuAt = Date.now()
            const note = t(dialogUp(paneId) ? "task.heldByDialog" : "task.heldByMenu")
            // The answer to the trust prompt can open the first-run wizard, with no pass in between that sees no question.
            if (menuTold && !trustHandled && drawn && note !== menuNote) {
              dropPaneNote(paneId, menuNote)
              tellPane(paneId, note)
              menuNote = note
            }
            if (!menuTold && drawn) {
              menuTold = true
              menuNote = note
              if (!trustHandled) tellPane(paneId, note)
              if (request && !senderHeard) {
                senderHeard = true
                const reader = mailPanes().find((pane) => pane.id === paneId)
                tellSender(request.from, formatHeldByMenu({ id: request.id, kind: "spawn" }, reader))
              }
            }
          } else if (menuTold && !trustHandled && drawn) {
            // Answered, and the task may wait on: the note goes at once, as the mail's does.
            menuTold = false
            dropPaneNote(paneId, menuNote)
          }
          const decision = decideOpening({
            ...clockAfterMenu({ startedAt, ...openingBytes }, menuAt),
            now: Date.now(),
            // Chunks xterm has not parsed: what they draw may be a menu.
            permissionPending: boxHolds || asked || unparsed.behind(paneId),
          })
          const step = openingStep(decision, silenceTold, openingBytes)
          if (step === "wait" || step === "drop") return
          /*
           * Said, not swallowed, and not given up: a session that comes late gets its task, and the sender, who would
           * otherwise believe it went, hears why it has not. The poll ends above, when the process exits.
           */
          if (step === "tell") {
            silenceTold = true
            setWb((w) =>
              updatePane(w, paneId, {
                status: "idle",
                activity: "ready",
              }),
            )
            tellPane(paneId, t("task.notSent"))
            if (request) {
              const reader = mailPanes().find((pane) => pane.id === paneId)
              tellSender(request.from, formatSilentStart(request.id, reader))
            }
            return
          }

          stopOpeningPoll(poll)
          if (menuTold) dropPaneNote(paneId, menuNote)
          if (trustSeen) dropPaneNote(paneId, t("task.confirmTrust"))
          dropHeldByDialog(paneId)
          setWb((w) =>
            updatePane(w, paneId, {
              status: "working",
              activity: "running",
            }),
          )
          // Opening tasks only — a line the user typed later is theirs alone.
          // Text and Enter apart, for the reason `typeLine` gives.
          // Into this poll's own session, the one checked above.
          const opening = typeIntoResumed ? task : withIntro(agentId, task)
          // Refused at the last moment, by a menu that came while it waited in the pane's line queue: said, not lost.
          const typeOpening = async () => {
            if ((await typeLineOutcome(session, opening, { mail: true })) !== "not-typed" || running.get(paneId) !== session)
              return
            setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
            tellPane(paneId, t("task.notTyped"))
          }
          // A task from `ade-msg spawn` is a request like any other: too long to type, it goes to the inbox.
          if (request) {
            const meta = { id: request.id, kind: "spawn" as const, from: request.from }
            void getHost().then(async (host) => {
              if (!host) return void typeOpening()
              // A prompt at start-up: the task waits among the held lines instead of going missing.
              if ((await deliverText(host, paneId, opening, meta)) === "held")
                heldLines.push({ paneId, text: opening, inbox: meta })
            })
          } else void typeOpening()
        }, 100)
        openingPolls.add(poll)
        openingPanes.set(poll, paneId)
      }
    } catch (e) {
      // Over the terminal: a pane started again keeps the old one live, and the transcript hidden.
      tellPane(paneId, startFailureText(String(e), agent))
      startRefusals.set(paneId, String(e))
      setWb((w) => updatePane(w, paneId, { status: "error", activity: "startFailed" }))
    }
  }

  /**
   * A session in a remote Space: ssh to the host, into its folder, then the
   * agent typed at the remote prompt the way the user would type it.
   *
   * Nothing local comes along — no resume id, no hook, no `ade-msg` notice:
   * those live on this machine, and the agent is on another one. What is typed
   * waits for the connection to settle and never goes into a password,
   * passphrase or fingerprint question; the user answers those in the pane.
   */
  const startRemoteProcess = async (
    paneId: string,
    agentId: string,
    command: string,
    task: string,
    target: RemoteTarget,
    host: NonNullable<Awaited<ReturnType<typeof getHost>>>,
    start: symbol,
  ) => {
    const args = sshArgs(target)
    const home = host.homeDir ? await host.homeDir().catch(() => undefined) : undefined
    const shellOnly = agentId === "terminal"
    paneNonces.delete(paneId)
    activityOf.delete(paneId)
    pasteModes.forget(paneId)
    records.typed.forget(paneId)
    setWb((w) =>
      updatePane(w, paneId, {
        cwd: remoteRoot(target),
        tree: undefined,
        resumeId: undefined,
        status: task.trim() ? "working" : "idle",
        activity: "sshConnecting",
      }),
    )
    appendLine(paneId, `ssh ${args.join(" ")}`, "shell")

    let tail = ""
    // What the shell printed since the last step was typed: where «command not found» would show.
    let sinceStep = ""
    // The shell's prompt as it was when the agent was typed: the shell coming back to it means the agent is not running.
    let promptBefore = ""
    let textAt: number | undefined
    let spawned: SpawnedSession | undefined
    // The host refused to start it: said by `onRefused`, then the exit that follows.
    let refused = false
    // Closed or started again while it was starting: its exit is not the pane's (SES-2).
    let superseded = false
    try {
      if (!running.starting(paneId, start)) return
      startOnCleanScreen(paneId)
      discardNotes.started(paneId)
      menuHold.forget(paneId)
      newProcessOnPane(paneId)
      undrawnSince.set(paneId, Date.now())
      if (heldBySilenceNoted.delete(paneId)) dropPaneNote(paneId, t("note.mailHeldBySilence"))
      dropHeldByMenu(paneId)
      dropHeldByDialog(paneId)
      // Born at the pane's size, not the host's 120x30 (S77); undefined for a pane not yet fitted.
      const bornAt = ptySize(paneId)
      const paneToken = await freshPaneToken(host, paneId)
      const session = await host.spawn({
        ...bornAt,
        command: "ssh",
        args,
        ...(home ? { cwd: home } : {}),
        onData: (chunk, written) => {
          lastOutputAt.set(paneId, Date.now())
          // ConPTY's own bytes are not ssh having said anything (`bytesAfter`).
          if (drawsText(chunk)) textAt = Date.now()
          pasteModes.note(paneId, chunk)
          tail = (tail + stripAnsi(chunk)).slice(-400)
          // Whole, up to a generous cap: a PowerShell 5.1 error is 400+ characters, and what says it comes first.
          sinceStep = (sinceStep + stripAnsi(chunk)).slice(-8000)
          feedTerminal(paneId, chunk, written)
          return true
        },
        linesTogether: paneLines.together,
        onLine: (line, stream) => appendLine(paneId, line, stream === "err" ? "note" : "step"),
        onExit: (code) => {
          if (superseded) return
          if (!running.has(paneId) || running.get(paneId) === spawned)
            finish(paneId, code, refused ? "connectFailed" : undefined)
        },
        onRefused: (reason) => {
          refused = true
          tellPane(paneId, connectFailureText(reason))
          startRefusals.set(paneId, reason)
        },
        pane: paneId,
        paneToken,
      })
      // As for a local session: closed or started again meanwhile, the connection is ended (SES-2).
      if (!wb().panes.some((pane) => pane.id === paneId)) running.cancelStart(paneId)
      if (!running.adopt(paneId, start, session, refused)) {
        superseded = true
        return
      }
      spawned = stampingInput(session, () => lastInputAt.set(paneId, Date.now()))
      touchRunning()
      resyncSize(paneId, session, bornAt)

      const steps = [...(shellOnly ? [] : [command]), ...(task.trim() ? [task] : [])]
      if (steps.length === 0) return
      let index = 0
      let stepStart = Date.now()
      let stepFirst: number | undefined
      let stepHeldTold = false
      let stepBox: ComposerState | undefined
      let stepBoxAt = 0
      let stepReadySince: number | undefined
      const poll = setInterval(() => {
        if (running.get(paneId) !== session) {
          stopOpeningPoll(poll)
          return
        }
        const last = lastOutputAt.get(paneId)
        if (textAt !== undefined && textAt > stepStart) stepFirst ??= textAt
        const lastLine =
          tail
            .split(/\r?\n|\r/)
            .filter((line) => line.trim())
            .pop() ?? ""
        // The task, once the agent is up: only into its box, where ADE knows it. The first step goes into the shell.
        const stepAt = Date.now()
        if (stepAt - stepBoxAt >= BOX_READ_MS) {
          stepBoxAt = stepAt
          stepBox = !shellOnly && index === 1 ? composerNow(paneId) : undefined
          stepReadySince = stepBox === "ready" ? (stepReadySince ?? stepAt) : undefined
          if (stepBox !== undefined && stepBox !== "ready" && !questionOpen(paneId)) noteMailHeld(paneId, undefined, true)
        }
        const boxHolds =
          stepBox !== undefined &&
          !(stepReadySince !== undefined && stepAt - stepReadySince >= OPENING_SETTLE_MS) &&
          !deliverNow.armed(paneId, stepAt)
        const agentGone = !shellOnly && index === 1 && (agentMissing(sinceStep, command) || shellReturned(sinceStep, promptBefore))
        // A box that never comes, because the agent never started: the shell has already said so.
        if (boxHolds && agentGone) {
          stopOpeningPoll(poll)
          tellPane(paneId, t("task.agentMissing", command))
          setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
          return
        }
        // A password or a menu is waited out for as long as it takes, and said once, with the step that has not gone.
        const asking = sshAsking(lastLine) || boxHolds || (stepBox !== "ready" && questionOpen(paneId))
        if (asking && !stepHeldTold && Date.now() - stepStart >= REMOTE_STEP_NOTE_MS) {
          stepHeldTold = true
          tellPane(paneId, t("task.stepHeld", String(steps[index])))
        }
        const decision = decideOpening({
          startedAt: stepStart,
          firstByteAt: stepFirst,
          lastByteAt: stepFirst === undefined ? undefined : last,
          now: Date.now(),
          permissionPending: asking,
          // The first step waits out a password typed by hand.
          ...(index === 0 ? { timeoutMs: 180_000 } : {}),
        })
        if (decision === "wait") return
        if (decision === "abandon") {
          stopOpeningPoll(poll)
          tellPane(paneId, t("task.stepNotSent", String(steps[index])))
          setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
          return
        }
        // The agent was typed and the shell answered that it has none: the task is not a command for this shell.
        if (agentGone) {
          stopOpeningPoll(poll)
          tellPane(paneId, t("task.agentMissing", command))
          setWb((w) => updatePane(w, paneId, { status: "idle", activity: "ready" }))
          return
        }
        const text = steps[index]!
        if (stepHeldTold) dropPaneNote(paneId, t("task.stepHeld", text))
        if (!shellOnly && index === 0) promptBefore = lastLineOf(tail)
        const intoShell = index === 0
        index += 1
        sinceStep = ""
        void typeLine(session, text, { intoShell, mail: !intoShell })
        setWb((w) =>
          updatePane(w, paneId, { activity: index < steps.length || !task.trim() ? "connected" : "running" }),
        )
        if (index >= steps.length) {
          stopOpeningPoll(poll)
          return
        }
        stepStart = Date.now()
        stepFirst = undefined
        stepHeldTold = false
      }, 150)
      openingPolls.add(poll)
    } catch (e) {
      tellPane(paneId, connectFailureText(String(e)))
      startRefusals.set(paneId, String(e))
      setWb((w) => updatePane(w, paneId, { status: "error", activity: "connectFailed" }))
    }
  }

  /** Adds a remote Space, makes it the one in use, and opens a terminal on it. */
  const addRemoteSpace = async (target: RemoteTarget) => {
    const host = await getHost()
    if (!host) return
    const opened = await discoverProject(host, remoteRoot(target))
    const newRecents = addRecent(recents(), { root: opened.root, name: opened.name })
    setRecents(newRecents)
    localStorage.setItem("ade.recents", serializeRecents(newRecents))
    setProject(opened)
    setWb((w) => ({ ...w, projectPath: opened.root, expandedId: undefined, focusedId: focusInProject(w, opened) }))
    setRemoteOpen(false)
    if (!wb().panes.some((pane) => belongsTo(pane, opened))) {
      addAgent(
        { agentId: "terminal", count: 1, task: "", title: `ssh ${target.destination}` },
        { index: 1, agentId: "terminal", role: "shell" },
      )
    }
  }

  /**
   * Starts the sessions a launch describes — the ones the form promised.
   *
   * `willLaunch` decides what each slot is: which agent, and whether it is an
   * agent, a reviewer, or the shell a workbench preset puts in slot two. The
   * form has always drawn its "Partirà" list from it, and the launch used to
   * ignore it entirely and start `count` copies of the chosen agent. Picking
   * "Banco di lavoro" showed "2. Terminal — shell" and started a second copy
   * of the same agent instead.
   */
  const launchSessions = (input: { agentId: string; count: number; task: string; preset?: string }) => {
    const entries = willLaunch({
      preset: input.preset as PresetId | undefined,
      agentId: input.agentId,
      count: input.count,
    })
    for (const entry of entries) addAgent(input, entry)
  }

  const addAgent = (
    input: {
      agentId: string
      count: number
      task: string
      preset?: string
      title?: string
      workspaceId?: string
      /** That project's folder, when known: the name alone can belong to two. */
      projectRoot?: string
      /** A spawned session's own checkout, with the branch it is on. */
      worktree?: { path: string; branch: string }
      spawnArgs?: string[]
      /** Start as a fork of another conversation: the arguments, and the child's id when known. */
      fork?: { args: string[]; resumeId?: string }
    },
    entry: LaunchEntry,
  ) => {
    const id = `n${Date.now()}-${entry.index}-${++paneSequence}`
    // A shell slot opens a terminal, so the task the form collected is meant
    // for the agent beside it, not for a prompt nothing will read.
    const task = entry.role === "shell" ? "" : input.task
    const hasInitialTask = Boolean(task.trim())
    const open = project()
    // Another project's session (a subagent spawned from there) keeps that project's name; its root is found at start.
    const currentProj = input.projectRoot
      ? paneProject({ projectRoot: input.projectRoot }, open, []).kind === "open"
        ? open
        : undefined
      : input.workspaceId && input.workspaceId !== open?.name
        ? undefined
        : open
    const workspaceId = input.workspaceId || currentProj?.name || "workspace"
    const projectRoot = input.projectRoot ?? currentProj?.root
    // Numbered within the pane's own project: the first Terminal of a project is «Sessione 1» whatever the others hold.
    const title =
      input.title ||
      task ||
      defaultPaneTitle(
        entry.role,
        entry.index,
        agentLabel(entry.agentId),
        titlesOfProject(wb().panes, { workspaceId, ...(projectRoot ? { projectRoot } : {}) }),
      )
    setWb((w) =>
      addPane(
        w,
        {
          id,
          title,
          // If there is an initial task, provisioning begins; otherwise idle ("disponibile")
          status: hasInitialTask ? "provisioning" : "idle",
          activity: hasInitialTask ? "starting" : "ready",
          model: entry.agentId,
          agent: entry.agentId,
          mode: input.preset ?? "custom",
          task,
          lines: [{ kind: "note", text: task || t("task.none") }],
          workspaceId,
          ...(projectRoot ? { projectRoot } : {}),
          cwd: input.worktree?.path ?? currentProj?.root,
          tree: input.worktree
            ? { branch: input.worktree.branch, fidelity: "full", note: t("pane.tree.worktree", input.worktree.path) }
            : currentProj?.branch
              ? { branch: currentProj.branch, fidelity: "project" }
              : undefined,
          ...(input.worktree ? { worktree: input.worktree.path } : {}),
          ...(input.spawnArgs?.length ? { spawnArgs: input.spawnArgs } : {}),
          ...(input.fork?.resumeId ? { resumeId: input.fork.resumeId } : {}),
        },
        // The open project, so a session named for another one does not take the focus unseen.
        open,
      ),
    )
    setStarting(false)
    // A fork opens as a resumed conversation, and the task is typed into it all the same.
    const started = input.fork
      ? startProcess(id, entry.agentId, task, { kind: "resume", via: "id", args: input.fork.args }, undefined, true)
      : startProcess(id, entry.agentId, task)
    void started.catch(() => {})
    // Handed back for the callers that need to keep talking to the pane they
    // just made; `launchSessions` ignores it. `started` settles when the start is over, however it went.
    return { id, title, started }
  }

  /**
   * One session, started exactly the way the launch form starts one.
   *
   * This is `addAgent` with its result kept rather than a second copy of the
   * pane-creation logic: voice needs the pane id back, because a spoken plan
   * sends its follow-up prompts to the session it just opened. The slot number
   * continues the open project's own count, so an unnamed session reads as
   * "Sessione 3 — Claude Code" next to the two already there.
   */
  const openVoiceSession = (input: { agentId: string; task: string }) => {
    const open = project()
    const mine = open ? wb().panes.filter((p) => belongsTo(p, open)) : wb().panes
    const created = addAgent(
      { agentId: input.agentId, count: 1, task: input.task },
      { index: mine.length + 1, agentId: input.agentId, role: "agent" },
    )
    return { paneId: created.id, title: created.title }
  }

  /**
   * Opens a session as one of the bots — which is to say, as a ragu agent.
   *
   * `ragu --agent <name>` and nothing else: the same line the user would
   * type, in a real terminal, with the bot's persona and its tools and its
   * pinned model already in the file ragu reads. The view switches to the
   * grid because otherwise the session starts somewhere the user is not
   * looking, and a button that appears to do nothing is worse than one that
   * takes you where it went.
   */
  const openBotSession = (bot: AgentFile) => {
    const launch = botLaunch(bot)
    if (!launch) return undefined
    const open = project()
    const mine = open ? wb().panes.filter((p) => belongsTo(p, open)) : wb().panes
    const id = `n${Date.now()}-bot-${++paneSequence}`

    setWb((w) =>
      addPane(w, {
        id,
        title: bot.identifier,
        status: "idle",
        activity: "ready",
        model: bot.model ?? launch.command,
        agent: launch.agentId,
        mode: "bot",
        task: "",
        lines: [{ kind: "note", text: `${launch.command} ${launch.args.join(" ")}` }],
        ...here(),
        /*
         * The bot's own flags, kept with the pane (review, ALTO 5): handed only
         * to this start, a restart ran the bare agent, without `--agent` and on
         * the default model, which can be a paid one.
         */
        ...(launch.args.length ? { spawnArgs: [...launch.args] } : {}),
      }),
    )
    /* Narrowed to nothing, or the grid keeps showing whichever session was
       expanded and the one just started is off screen. */
    setWb((w) => ({ ...w, view: "code", focusedId: id, expandedId: undefined }))
    setStarting(false)
    void startProcess(id, launch.agentId, "")
    return { id, index: mine.length + 1 }
  }

  /*
   * A runner's own sign-in, in a pane of its own: the browser flow and the
   * code to paste are the CLI's, and a terminal is where it expects them.
   */
  const openLoginSession = (runner: Runner) => {
    const agentId = runner.id === "claude" ? "claude-code" : runner.id
    if (!agentById(agentId) || runner.login.length === 0) return
    const id = `n${Date.now()}-login-${++paneSequence}`
    setWb((w) =>
      addPane(w, {
        id,
        title: t("pane.runnerLogin", runner.label),
        status: "idle",
        activity: "ready",
        model: runner.command,
        agent: agentId,
        mode: "bot",
        task: "",
        lines: [{ kind: "note", text: `${runner.command} ${runner.login.join(" ")}` }],
        ...here(),
        signIn: [...runner.login],
      }),
    )
    setWb((w) => ({ ...w, view: "code", focusedId: id, expandedId: undefined }))
    setStarting(false)
    void startProcess(id, agentId, "", undefined, [...runner.login])
  }

  /** The host calls the Estensioni page edits `.mcp.json` with; undefined without a writable host. */
  const [extensionsIo, setExtensionsIo] = createSignal<McpConfigIO>()
  void getHost().then((host) => {
    if (!host?.readTextFile || !host.writeTextFile) return
    setExtensionsIo({
      readTextFile: (path, maxBytes) => host.readTextFile!(path, maxBytes),
      writeTextFile: (path, contents) => host.writeTextFile!(path, contents),
      ...(host.exists ? { exists: (path: string) => host.exists!(path) } : {}),
    })
  })

  /** A server's guide or source, in a browser pane: ADE has no way to hand a URL to the system browser. */
  const openGuide = (url: string) => {
    setVoiceSettingsOpen(false)
    setWb((w) => ({
      ...addPane(w, {
        id: newPaneId("b"),
        title: t("pane.mcpGuide.title"),
        status: "working",
        model: "—",
        mode: "browser",
        browserUrl: url,
        ...here(),
        lines: [],
      }),
      view: "code",
    }))
  }

  /*
   * The world's picture of ADE (RaguVerse). Built only while a RaguVerse panel
   * exists, and from what the panes' own headers read: the agent's report, a
   * standing permission prompt, and whether the process is there.
   */
  const worldSlots = createSlotBook()
  /*
   * The quota store, held only while a RaguVerse panel exists, so a session at
   * its limit reads as one in the world as it does in its header (`limit`).
   * Taken in the memo and not in an effect: the effect would run after the
   * first picture, and the store's signals would not be read by it.
   */
  let worldQuota: ReturnType<typeof useSharedQuota> | undefined
  const worldOpen = createMemo(() => wb().panes.some((pane) => pane.mode === "raguverse"))
  createEffect(() => {
    if (worldOpen()) return
    worldQuota?.release()
    worldQuota = undefined
  })
  onCleanup(() => worldQuota?.release())
  const worldPicture = createMemo<Snapshot | undefined>((previous) => {
    const panes = wb().panes
    if (!worldOpen()) return undefined
    worldQuota ??= useSharedQuota()
    const quotas = worldQuota.store
    const open = project()
    return worldSnapshot({
      panes,
      ...(open ? { open: { name: open.name, root: open.root } } : {}),
      facts: (pane) => ({
        activity: records.reports()[pane.id]?.activity,
        exited: !isRunning(pane.id),
        hasActions: Boolean(records.permissions()[pane.id]),
        quota: quotaForAgent(pane.agent ?? pane.model, quotas.snapshot(), quotas.now()),
      }),
      decisions: decisionsWaiting() + designWaiting(),
      now: Date.now(),
      ...(previous ? { previous } : {}),
      slots: worldSlots,
    })
  })

  /** A project's folder, from the id the world knows its shop by: the world never sees a path. */
  const rootOfShop = (id: string): string | undefined => {
    const known = [
      project(),
      ...recents(),
      ...wb().panes.flatMap((pane) => (pane.projectRoot ? [{ name: pane.workspaceId, root: pane.projectRoot }] : [])),
    ]
    return known.find((candidate) => candidate && shopId(candidate) === id)?.root
  }

  const gridPanes = createPaneRenderer({
    wb,
    setWb,
    project,
    records,
    liveTerminals,
    isRunning,
    sessionFor: (id) => running.get(id),
    appendLine,
    tellPane,
    close,
    saveFile: (id) => void saveFile(id),
    turnSubmitted,
    promptAnswered,
    menuOpen: menuOnScreen,
    menuEnter,
    deliverNowOffered: (id) => deliverNowPanes().has(id),
    deliverNow: pressDeliverNow,
    followKeys: (id, data) => {
      const pane = wb().panes.find((candidate) => candidate.id === id)
      if (pane && hasTerminal(id)) followKeys(getTerminal(id).terminal, pane.agent ?? pane.model ?? "", data)
    },
    interrupted,
    restart: (pane, line) => void reopen(pane, line),
    suspendCheck: suspendCheckFor,
    suspend: (id) => void suspendSession(id),
    resume: (id) => void resumeSession(id),
    pickVideo,
    pickModel,
    readBytes: (path, maxBytes) =>
      getHost().then((host) => {
        if (!host?.readBytes) throw new Error(t("host.error.cannotReadBinary"))
        return host.readBytes(path, maxBytes)
      }),
    readDir: (path) => getHost().then((host) => (host?.readDir ? host.readDir(path) : [])),
    revealFile: (path) =>
      getHost().then((host) => {
        if (!host?.revealInFolder) throw new Error(t("host.error.cannotReveal"))
        return host.revealInFolder(path)
      }),
    listArchive: (path) =>
      getHost().then((host) => {
        if (!host?.listArchive) throw new Error(t("host.error.cannotReadBinary"))
        return host.listArchive(path)
      }),
    captureFrame,
    world: {
      picture: worldPicture,
      openSession: (paneId) => void openSession(paneId),
      focusProject: (id) => {
        const root = rootOfShop(id)
        if (root) void switchProjectTo(root)
      },
      // Read as one of ADE's own bindings, and run by its id only if it is navigation: no key event is made for the world.
      chord: (chord) => {
        const id = forwardedCommand(bindings, chord, platform)
        if (id) void runCommand(id)
        else console.warn("[raguverse] scorciatoia non inoltrata: non è di navigazione")
      },
      ignored: (reason) => console.warn(`[raguverse] ignorato: ${reason}`),
      assets: () => getHost(),
    },
    learn: {
      progress: () =>
        getHost().then((host) =>
          host?.learnProgressGet && host.learnProgressSet
            ? { load: host.learnProgressGet, save: host.learnProgressSet }
            : undefined,
        ),
      ignored: (reason) => console.warn(`[impara] ignorato: ${reason}`),
    },
    guessServers,
    confirmOpen,
    decisions: decisionsHub,
    design: designHub,
    panels,
    mailWaiting,
    showMail,
    dismissNotices,
    openLink: (id, request) => void openLink(id, request),
    openFileLink: (id, link) => {
      // Refused: the note goes back to the file pane, which flashes it (it has no transcript to append to).
      if (link.kind === "file") return markdownLinkRefusal(link.path, projectRoots(), openFile)
      const pane = wb().panes.find((candidate) => candidate.id === id)
      openOwnedBrowser(link.url, { id, title: pane?.title ?? "" }, true)
    },
    typeAsUser,
    announceToAll,
    pluginRuntime,
    browserControllers,
    sendBrowserRequest,
    sendSheetNotes,
  })

  const paletteChord = createMemo(() => {
    const entry = DEFAULT_BINDINGS.find((binding) => binding.commandId === "palette.open")
    return entry ? formatChord(parseChord(entry.chord, platform), platform) : ""
  })

  return (
    <div data-component="ade-shell" data-theme={theme()}>
      {/* First, so it is over the workbench while the workbench is still
          half-built. It unmounts itself once its fade is done. */}
      <Splash visible={booting() !== undefined} status={booting()} onDismiss={dismissSplash} />

      <header
        data-slot="ade-bar"
        data-platform={isTauriDesktop() && isMacOS() ? "macos" : undefined}
        data-tauri-drag-region
        onDblClick={(e) => {
          if (e.target === e.currentTarget) void adeWindowToggleMaximize()
        }}
      >
        {/* Three groups in a grid: who and where on the left, the navigation
            in the middle, the controls on the right. The left one gives way
            first, so nothing is ever laid over anything (DS-polish). */}
        <div data-slot="ade-bar-side" data-side="start">
          {/*
            The mark, not the word: the Ragu Code pot, in its own colours
            on any theme, still (no loop).
            The name stays in the accessibility tree: the mark is decorative
            and the label is on the box around it.
          */}
          <Show when={!(isTauriDesktop() && isMacOS())}>
            <span data-slot="ade-brand" role="img" aria-label={BRAND.name}>
              <RaguPotMark size={30} />
            </span>
          </Show>
          <ProjectBar
            project={project()}
            adeVersion={installedVersion()}
            raguVersion={raguVersion()}
            sessions={barSessionCount(wb().panes, project(), chatStore)}
          />
          <SidebarToggle
            hidden={sidebarHidden()}
            onToggle={toggleSidebar}
            shortcut={formatChord(parseChord("mod+shift+b", platform), platform)}
          />
        </div>

        <div data-slot="ade-bar-center">
          {/* A segmented control rather than loose chips: with four sections
            the set is the navigation, and it has to read as one object with
            one selection — not as four independent toggles. */}
          <PillTabs
            role="tab"
            ariaLabel={t("bar.sections")}
            items={VISIBLE_VIEWS.map((view) => ({
              id: view,
              label: ADE_VIEW_LABELS[view],
              // The Bot section says how many bots wait for the user, from any section.
              ...(view === "bot" ? approvalBadge(waitingApprovals()) : {}),
            }))}
            active={wb().view}
            onSelect={(id) => setWb((w) => ({ ...w, view: id as AdeView }))}
          />
          {/* The palette, next to the sections rather than in the middle of the
            bar: it is navigation too — the way to reach what the four tabs do
            not show — and it belongs with the thing it extends. Reduced to its
            icon so the group stays one object; the chord is in the tooltip,
            which is where a shortcut for a control this small belongs. */}
          <button
            type="button"
            data-slot="ade-icon"
            data-action="palette"
            onClick={() => setPaletteOpen(true)}
            aria-label={t("bar.palette")}
            title={`${t("bar.palette")}  ${paletteChord()}`}
          >
            <svg
              viewBox="0 0 16 16"
              width="14"
              height="14"
              aria-hidden="true"
              fill="none"
              stroke="currentColor"
              stroke-width="1.4"
            >
              <circle cx="7" cy="7" r="4.2" />
              <path d="M10.2 10.2L14 14" stroke-linecap="round" />
            </svg>
          </button>
          {/* Decisions and design proposals: segmented pill buttons (T1).
            Always visible, with badges for open items (> 0) and queue info in tooltip. */}
          <PillTabs
            role="button"
            dataSlot="ade-pill-tabs"
            ariaLabel={`${t("decisions.title")} · ${t("design.title")}`}
            items={queueItems()}
            onSelect={onSelectQueue}
          />
        </div>

        <div data-slot="ade-bar-side" data-side="end">
          {/*
          The column chips used to sit here — a label and five buttons, shown
          only in `code`. They were configuration parked among the verbs: a
          decision taken once and then left alone, holding a permanent seat in
          a bar where every other control does something to the project right
          now. They live in Impostazioni › Codice, with room to say what
          "auto" means. See `GridSection`.
        */}
          {/*
          One control: the orb.

          The assistant and dictation are two features — both always available,
          neither a position of a switch the other has to be turned off for —
          but they share one microphone, and the bar shows what the microphone
          is doing. Two lit controls for one open microphone was two answers to
          one question. Pressing the orb opens it for whichever feature is the
          default; the two chords open the one they name; and the orb says
          which has it, without ever turning into a microphone glyph.

          There used to be a second button here that opened the voice panel.
          It was the third way into the same screen — the sidebar has the gear,
          and three of the views link to it — and it put a configuration
          control in the middle of the toolbar's verbs.
        */}
          <div
            data-slot="ade-voice-controls"
            data-voice-mode={voiceEngine.isRunning() ? voiceEngine.activeMode() : undefined}
            title={voiceAvailable ? undefined : t("palette.voice.unsupported")}
          >
            <VoiceOrb engine={voiceEngine} class={voiceAvailable ? undefined : "disabled"} />
            <Show when={voiceAvailable}>
              <ListeningIndicator engine={voiceEngine} />
            </Show>
          </div>

          {/* Everything that opens a pane, behind one mark.
            One button per kind worked while there were two; with a video
            player, and an emulator and a 3D viewer behind it, the bar would
            become a row of verbs competing with the navigation beside it. */}
          {/* Always in the layout, hidden where it does nothing (DS-polish,
            closure 9): the right group keeps its width, and the navigation
            in the middle does not move from one view to the next. */}
          <div
            data-slot="ade-menu-anchor"
            data-idle={showsNewPane(wb().view) ? undefined : "true"}
            inert={!showsNewPane(wb().view)}
          >
            <button
              type="button"
              data-slot="ade-icon"
              data-action="new-pane"
              data-open={newPaneOpen() ? "true" : undefined}
              aria-haspopup="menu"
              aria-expanded={newPaneOpen()}
              ref={newPaneButton}
              onClick={() => setNewPaneOpen((open) => !open)}
              aria-label={t("bar.newPane")}
              title={t("bar.newPane")}
            >
              {/* Four frames: the grid this button adds to. */}
              <svg
                viewBox="0 0 16 16"
                width="15"
                height="15"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                stroke-width="1.3"
              >
                <rect x="2" y="2" width="5" height="5" rx="1.2" />
                <rect x="9" y="2" width="5" height="5" rx="1.2" />
                <rect x="2" y="9" width="5" height="5" rx="1.2" />
                <rect x="9" y="9" width="5" height="5" rx="1.2" />
              </svg>
            </button>

            <Show when={newPaneOpen() && showsNewPane(wb().view)}>
              <div
                data-slot="ade-menu"
                role="menu"
                aria-label={t("bar.newPane")}
                ref={(menu) => onCleanup(bindMenu(menu, { close: () => setNewPaneOpen(false), anchor: newPaneButton }))}
              >
                <For each={NEW_PANE_ITEMS}>
                  {(item) => (
                    <button
                      type="button"
                      role="menuitem"
                      data-slot="ade-menu-item"
                      onClick={() => {
                        setNewPaneOpen(false)
                        void runCommand(item.commandId)
                      }}
                    >
                      <span data-slot="ade-menu-glyph" aria-hidden="true">
                        <NewPaneGlyph kind={item.glyph} />
                      </span>
                      <span data-slot="ade-menu-text">
                        <span data-slot="ade-menu-label">{item.label}</span>
                        <span data-slot="ade-menu-hint">{item.hint}</span>
                      </span>
                    </button>
                  )}
                </For>
              </div>
            </Show>
          </div>

          {/* The user must never be unsure whether ADE is filming: the badge
            stays above everything, says where the file is going, and stops
            the take when clicked. In the bar, before the window controls:
            laid over the corner it covered minimise, maximise and close. */}
          <Show when={recordState().status !== "idle"}>
            <button
              type="button"
              data-slot="ade-rec"
              data-stopping={recordState().status === "stopping" ? "" : undefined}
              data-mic={recordMicOn() ? "" : undefined}
              title={
                recordState().status === "recording"
                  ? t(
                      recordMicOn() ? "record.active.mic" : "record.active.noMic",
                      recordState().status === "recording"
                        ? (recordState() as { recording: { path: string } }).recording.path
                        : "",
                    )
                  : t("record.closing")
              }
              aria-label={t("palette.record.stop")}
              onClick={() => void recorder.stop().then((problem) => problem && report(problem))}
            >
              <span data-slot="ade-rec-dot" aria-hidden="true" />
              {recordState().status === "recording" ? (recordMicOn() ? "REC · MIC" : "REC") : "…"}
            </button>
          </Show>

          {/* On macOS the traffic lights hold the left edge, so the mark takes
            the place the window controls have elsewhere. */}
          <Show when={isTauriDesktop() && isMacOS()}>
            <span data-slot="ade-brand" data-place="end" role="img" aria-label={BRAND.name}>
              <RaguPotMark size={30} />
            </span>
          </Show>

          <Show when={isTauriDesktop() && !isMacOS()}>
            <div data-slot="ade-window-controls" aria-label={t("bar.windowControls")}>
              <button
                type="button"
                data-slot="ade-win-btn"
                data-win="minimize"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  void adeWindowMinimize()
                }}
                title={t("window.minimize")}
                aria-label={t("window.minimize")}
              >
                <svg viewBox="0 0 10 1" width="10" height="1" style={{ "pointer-events": "none" }}>
                  <rect width="10" height="1" fill="currentColor" />
                </svg>
              </button>
              <button
                type="button"
                data-slot="ade-win-btn"
                data-win="maximize"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  void adeWindowToggleMaximize()
                }}
                title={t("window.maximize")}
                aria-label={t("window.maximize")}
              >
                <svg
                  viewBox="0 0 10 10"
                  width="10"
                  height="10"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1"
                  style={{ "pointer-events": "none" }}
                >
                  <rect x="0.5" y="0.5" width="9" height="9" rx="1" />
                </svg>
              </button>
              <button
                type="button"
                data-slot="ade-win-btn"
                data-win="close"
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  void adeWindowClose()
                }}
                title={t("window.close")}
                aria-label={t("window.close")}
              >
                <svg
                  viewBox="0 0 10 10"
                  width="10"
                  height="10"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="1.2"
                  style={{ "pointer-events": "none" }}
                >
                  <path d="M1 1L9 9M9 1L1 9" />
                </svg>
              </button>
            </div>
          </Show>
        </div>
      </header>

      <Show when={voiceNotice()}>
        {/* A Notice, not a hand-styled div: it escaped every stylesheet test with its inline style (DS-16). It stays an
            alert — a voice problem is something to hear at once — in the working tone it always had. */}
        <NoticeBanner
          tone="working"
          role="alert"
          data-slot="ade-voice-notice"
          closeLabel={t("bar.dismissNotice")}
          onClose={() => setVoiceNotice(undefined)}
        >
          {voiceNotice()}
        </NoticeBanner>
      </Show>

      <div data-slot="ade-body" data-sidebar-hidden={sidebarHidden() ? "true" : undefined}>
        <Sidebar
          workspaces={workspaces()}
          selectedSessionId={wb().focusedId}
          /* The bot section's roster lives in this column, where the sessions
             and files are otherwise: one list on the left, not two. The foot
             stays: the screenshots are what a bot will be shown. */
          content={
            wb().view === "bot" && isViewVisible("bot") ? (
              <BotsRoster {...(project()?.root ? { projectRoot: project()!.root } : {})} />
            ) : undefined
          }
          onSelectSession={(id) => void openSession(id)}
          /* No picker in the browser harness, so no button that could not work. */
          onAddProject={hasHost() ? () => void addProject() : undefined}
          onAddRemote={hasHost() ? () => setRemoteOpen(true) : undefined}
          onSelectProject={(id) => void switchProject(id)}
          /* With no project there is nothing to start an agent in: the screen says so, and the sidebar must not offer it. */
          onNewSession={project() ? () => setStarting(true) : undefined}
          noProject={!project()}
          /* The row menu's verbs: one callback each, into the functions above. */
          onRenameSession={(id) => void renameSession(id)}
          onCloseSession={(id) => {
            // The sidebar's ✕ is a click, not a shortcut held down: an agent
            // at work is stopped only after it is said out loud, the way the
            // pane's own ✕ does (review sidebar-clic, MEDIO 2).
            closer.close(id, { confirmRunning: true })
          }}
          onRestartSession={restartSession}
          onResumeSession={(id) => void resumeSession(id)}
          onCopySessionId={(id) => void copyToClipboard(id)}
          onCloseProjectSessions={(id) => void closeProjectSessions(id)}
          onRemoveProject={forgetSpaceRow}
          project={project()}
          searchFiles={hasHost() ? searchProjectFiles : undefined}
          selectedFilePath={selectedFile()}
          onSelectFile={(path) => void openFile(path)}
          onOpenSettings={() => openVoiceSettings()}
          bottom={
            <ShotTray
              shots={shotSource.shots()}
              unavailable={shotSource.state() === "none"}
              missing={shotSource.missing()}
              folder={shotSource.folder()}
              network={shotSource.state() === "network"}
              onChoose={shotSource.canChoose ? () => void shotSource.choose() : undefined}
              choosing={shotSource.choosing()}
              notice={shotSource.notice()}
              load={shotSource.load}
              onDismiss={shotSource.dismiss}
              onDelete={shotSource.remove}
              onSend={sendShotToFocused}
            />
          }
          /*
           * The theme and the bell, down beside the gear.
           *
           * They were in the top bar, among the buttons that open a pane,
           * start a session or search the project. Neither of them does
           * anything to the project: one is how the window looks and the
           * other is what it has already told you. Down here they sit with
           * the only other control of the same kind.
           */
          footerActions={
            <>
              <button
                type="button"
                data-slot="ade-icon"
                onClick={() => runCommand("theme.toggle")}
                aria-label={
                  theme() === "light"
                    ? t("settings.theme.toDark")
                    : theme() === "dark"
                      ? t("settings.theme.toGlass")
                      : t("settings.theme.toLight")
                }
                title={
                  theme() === "light"
                    ? t("settings.theme.toDark")
                    : theme() === "dark"
                      ? t("settings.theme.toGlass")
                      : t("settings.theme.toLight")
                }
              >
                <Show
                  when={theme() === "light"}
                  fallback={
                    <Show
                      when={theme() === "dark"}
                      fallback={
                        <svg
                          viewBox="0 0 16 16"
                          width="14"
                          height="14"
                          aria-hidden="true"
                          fill="none"
                          stroke="currentColor"
                          stroke-width="1.3"
                        >
                          <circle cx="8" cy="8" r="3.2" />
                          <path
                            d="M8 1v1.6M8 13.4V15M1 8h1.6M13.4 8H15M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1"
                            stroke-linecap="round"
                          />
                        </svg>
                      }
                    >
                      <svg
                        viewBox="0 0 16 16"
                        width="14"
                        height="14"
                        aria-hidden="true"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.3"
                      >
                        <path d="M4 2h8l3 5-7 7-7-7 3-5z" stroke-linejoin="round" />
                        <path d="M1 7h14M7.5 2l-2 5 2 7M8.5 2l2 5-2 7" stroke-linejoin="round" />
                      </svg>
                    </Show>
                  }
                >
                  <svg
                    viewBox="0 0 16 16"
                    width="14"
                    height="14"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.3"
                  >
                    <path d="M13 9.5A5.2 5.2 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" stroke-linejoin="round" />
                  </svg>
                </Show>
              </button>

              <Show when={gatewayBar?.status()}>
                {(bar) => (
                  <button
                    type="button"
                    data-slot="ade-icon"
                    data-action="gateway-status"
                    data-tone={bar().tone}
                    aria-label={bar().label}
                    title={bar().label}
                    onClick={() => openWaitingBot(bar().bot, undefined, "platforms")}
                  >
                    <span data-slot="gateway-dot" aria-hidden="true" />
                  </button>
                )}
              </Show>

              {/* The bell, and the only place a notice survives being missed.
                  `data-drop="up"` because at the foot of the column there is
                  nothing below the button to hang a menu on. */}
              <div data-slot="ade-menu-anchor" data-drop="up">
                <button
                  type="button"
                  data-slot="ade-icon"
                  data-action="notifications"
                  ref={noticesButton}
                  data-tone={bellTone(notices())}
                  aria-expanded={noticesOpen()}
                  onClick={() => {
                    const opening = !noticesOpen()
                    setNoticesOpen(opening)
                    // Opening is reading: they are one line each and all on screen.
                    if (opening) setNotices((list) => markAllRead(list))
                  }}
                  aria-label={
                    unreadCount(notices()) > 0 ? t("bell.unread", unreadCount(notices())) : t("bell.title")
                  }
                  title={t("bell.title")}
                >
                  <svg
                    viewBox="0 0 16 16"
                    width="15"
                    height="15"
                    aria-hidden="true"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.3"
                  >
                    <path
                      d="M8 2.2a3.8 3.8 0 0 1 3.8 3.8v2.2l1 2H3.2l1-2V6A3.8 3.8 0 0 1 8 2.2z"
                      stroke-linejoin="round"
                    />
                    <path d="M6.6 12.6a1.5 1.5 0 0 0 2.8 0" stroke-linecap="round" />
                  </svg>
                  <Show when={unreadCount(notices()) > 0}>
                    <span data-slot="ade-badge">{Math.min(unreadCount(notices()), 99)}</span>
                  </Show>
                </button>

                <Show when={noticesOpen()}>
                  <div
                    data-slot="ade-menu"
                    data-wide="true"
                    role="region"
                    aria-label={t("bell.title")}
                    ref={(menu) =>
                      onCleanup(bindMenu(menu, { close: () => setNoticesOpen(false), anchor: noticesButton }))
                    }
                  >
                    {/* The bell is where a release shows up, so it is also where
                        asking for one belongs: the answer lands in this list,
                        "nothing new" included. */}
                    <button
                      type="button"
                      data-slot="ade-menu-action"
                      data-action="update.check"
                      disabled={checkingUpdate()}
                      onClick={() => void checkForUpdates()}
                    >
                      {checkingUpdate() ? t("update.checking") : t("palette.update.check")}
                    </button>
                    <Show when={notices().length > 0} fallback={<p data-slot="ade-menu-empty">{t("bell.empty")}</p>}>
                      <div role="list" aria-label={t("bell.title")}>
                      <For each={notices()}>
                        {(notice) => (
                          <div data-slot="ade-notice-row" data-kind={notice.kind} role="listitem">
                            <span data-slot="ade-notice-text">{notice.text}</span>
                            <Show when={notice.restore}>
                              {(copy) => (
                                <Show
                                  when={restoreAsking() === copy()}
                                  fallback={
                                    <>
                                      <button type="button" data-slot="ade-notice-link" onClick={() => setRestoreAsking(copy())}>
                                        {t("workspace.restore.action")}
                                      </button>
                                      {/* The offer is not made again for this copy; the copy itself stays. */}
                                      <button
                                        type="button"
                                        data-slot="ade-notice-link"
                                        onClick={() => {
                                          ignoreRestore(localStorage, copy())
                                          setNotices((list) => dismissNotice(list, notice.id))
                                        }}
                                      >
                                        {t("workspace.restore.ignore")}
                                      </button>
                                    </>
                                  }
                                >
                                  <span data-slot="ade-notice-text">{t("workspace.restore.confirm")}</span>
                                  <button type="button" data-slot="ade-notice-link" onClick={() => restoreSessions(copy())}>
                                    {t("workspace.restore.yes")}
                                  </button>
                                  <button type="button" data-slot="ade-notice-link" onClick={() => setRestoreAsking(undefined)}>
                                    {t("workspace.restore.no")}
                                  </button>
                                </Show>
                              )}
                            </Show>
                            <Show when={notice.bot}>
                              {(bot) => (
                                <button
                                  type="button"
                                  data-slot="ade-notice-link"
                                  onClick={() => (notice.tab ? openWaitingBot(bot(), undefined, notice.tab) : openWaitingBot(bot(), notice.room))}
                                >
                                  {notice.tab === "platforms" ? t("gateway.panel.openPlatforms") : notice.room ? t("bots.waiting.openRoom") : t("bots.waiting.open")}
                                </button>
                              )}
                            </Show>
                            <Show when={notice.href}>
                              {(href) => (
                                <Show
                                  when={!updating()}
                                  fallback={
                                    <span
                                      data-slot="ade-notice-progress"
                                      role="progressbar"
                                      aria-valuemin={0}
                                      aria-valuemax={100}
                                      aria-valuenow={progressPercent(updateProgress())}
                                      aria-label={updateProgressText()}
                                    >
                                      <span data-slot="ade-notice-progress-text">
                                        {updateProgressText()}
                                        <Show when={hiddenAsk()}>
                                          <button
                                            type="button"
                                            data-slot="ade-notice-progress-show"
                                            onClick={showUpdate}
                                          >
                                            {t("update.dialog.show")}
                                          </button>
                                        </Show>
                                      </span>
                                      <span data-slot="ade-notice-progress-track">
                                        <span
                                          data-slot="ade-notice-progress-fill"
                                          data-indeterminate={
                                            progressPercent(updateProgress()) === undefined ? "true" : undefined
                                          }
                                          style={{ width: `${progressPercent(updateProgress()) ?? 100}%` }}
                                        />
                                      </span>
                                    </span>
                                  }
                                >
                                  <button
                                    type="button"
                                    data-slot="ade-notice-link"
                                    onClick={() => void installUpdate(href())}
                                  >
                                    {t("update.action")}
                                  </button>
                                </Show>
                              )}
                            </Show>
                            <IconButton
                              size="sm"
                              data-slot="ade-notice-dismiss"
                              label={t("bell.dismiss.named", notice.text)}
                              title={t("bar.dismissNotice")}
                              onClick={() => setNotices((list) => dismissNotice(list, notice.id))}
                            >
                              <span data-ui="icon-cross" aria-hidden="true" />
                            </IconButton>
                          </div>
                        )}
                      </For>
                      </div>
                    </Show>
                  </div>
                </Show>
              </div>
            </>
          }
        />

        <Show when={recordAsk()}>
          {(ask) => (
            <RecordConsentDialog
              target={ask().target}
              {...(ask().asker ? { asker: ask().asker } : {})}
              onAnswer={(consent) => ask().answer(consent)}
            />
          )}
        </Show>

        <Show when={updateAsk()}>
          {(ask) => (
            <UpdateDialog
              fromVersion={installedVersion()}
              toVersion={ask().version}
              releaseUrl={ask().href}
              running={ask().running}
              updating={updating()}
              progress={updateProgress()}
              error={updateError()}
              onLater={() => {
                setHiddenAsk(updating() ? ask() : undefined)
                setUpdateError(undefined)
                setUpdateAsk(undefined)
              }}
              onGo={() => void runUpdate()}
              onOpenRelease={() => void openNoticeLink(ask().href)}
            />
          )}
        </Show>

        <main data-slot="ade-main">
          {/* Above the section rather than over it: these messages are about
              something that already happened, so they must not cover the
              thing the user is about to look at. Dismissed by hand, because a
              failed save that vanishes on a timer is a failed save nobody
              read. */}
          <Show when={notice()}>
            {(text) => (
              // Keyed on the role: a role changed on a live element is not reliably announced, so going from an info to
              // an error re-creates the strip and the reader hears the alert inserted. Not keyed on the text: info after
              // info must still be read.
              <Show when={noticeRole()} keyed>
                {(role) => (
                  <div data-slot="ade-notice" role={role}>
                    <span data-slot="ade-notice-text">{text()}</span>
                    <Show when={noticeAction()?.text === text() ? noticeAction() : undefined}>
                      {(action) => (
                        <button type="button" data-slot="ade-notice-action" onClick={() => action().run()}>
                          {action().label}
                        </button>
                      )}
                    </Show>
                    <IconButton
                      size="sm"
                      data-slot="ade-notice-close"
                      label={t("bar.dismissNotice")}
                      onClick={() => setNotice(undefined)}
                    >
                      <span data-ui="icon-cross" aria-hidden="true" />
                    </IconButton>
                  </div>
                )}
              </Show>
            )}
          </Show>

          <Show when={wb().view === "agent"}>
            <AgentConsole
              history={voiceEngine.history()}
              running={voiceEngine.isRunning()}
              status={voiceEngine.status()}
              partial={voiceEngine.partialTranscript()}
              canPlan={hasVoiceAgent() && voiceSettings().agentEngine !== "off"}
              hasKey={transcriptionReady(voiceSettings())}
              hasAgent={hasVoiceAgent()}
              hasVoice={voiceInstalled() && !voiceError()}
              isVoiceDownloading={voiceDownloading()}
              voiceError={voiceError()}
              onDownloadVoice={() => void downloadNaturalVoice()}
              onOpenKeySettings={() => openVoiceSettings("voice-sec-backend")}
              onOpenAgentSettings={() => openVoiceSettings("set-sec-provider")}
              held={voiceEngine.held()}
              onSubmit={(text) => void voiceEngine.submitText(text)}
              onToggleMic={() => void (voiceEngine.isRunning() ? voiceEngine.stop() : voiceEngine.toggle())}
              onOpenSettings={(sec) => openVoiceSettings(sec)}
            />
          </Show>

          <Show when={wb().view === "chat" && isViewVisible("chat")}>
            <Chat projectRoot={project()?.root} />
          </Show>

          <Show when={wb().view === "bot" && isViewVisible("bot")}>
            {/* A bot is a ragu agent, so there is no key to ask for and no
                roster of ADE's own: the section reads the files ragu reads,
                and starting one is the session the user would start. */}
            <BotsMain
              {...(project()?.root ? { projectRoot: project()!.root } : {})}
              onLaunch={(bot) => openBotSession(bot)}
              onOpenFile={(path) => void openFile(path)}
              onOpenKeys={() => openVoiceSettings("set-sec-keys")}
            />
          </Show>

          <Show when={wb().view === "code"}>
            {/* Without a project there is nothing to run an agent in, and in the
                browser there is no way to run one at all. Offering the launch
                screen there would be offering a button that cannot work. */}
            <Show
              when={project()}
              fallback={<EmptyProject hasHost={hasHost()} onOpenProject={() => runCommand("project.open")} />}
            >
              {/* Counted within the project, not across all of them: standing
                  in a project with no sessions must offer the launch screen,
                  even while another project's sessions are still running. */}
              <Show
                when={gridPanes().length > 0 && !starting()}
                fallback={
                  <SessionNew
                    workspace={project()?.name || t("new.unnamedProject")}
                    path={project()?.root || ""}
                    /* Cancelling is only offered when there is something to go
                       back to; on an empty workbench it would lead nowhere. */
                    onClose={
                      gridPanes().length > 0
                        ? () => {
                            setLauncherAgent(undefined)
                            setStarting(false)
                          }
                        : undefined
                    }
                    {...(launcherAgent() ? { initialAgent: launcherAgent()! } : {})}
                    onLaunch={(input) => {
                      setLauncherAgent(undefined)
                      launchSessions(input)
                    }}
                    /* The install line of a missing agent, typed into a terminal the user can see: a shell's task is
                       the command itself (`withIntro` leaves it alone), run as the user's own, never hidden and never
                       elevated. */
                    onInstall={(input) => {
                      const made = addAgent(
                        {
                          agentId: "terminal",
                          count: 1,
                          task: typedInstallLine(input.line),
                          title: t("install.paneTitle", input.label),
                        },
                        { index: 1, agentId: "terminal", role: "agent" },
                      )
                      // The form goes away with the new pane: the pane follows its own end and says what comes next.
                      setWb((w) => updatePane(w, made.id, { installFor: input.agentId }))
                      tellPane(made.id, t("install.paneNote", input.label))
                    }}
                  />
                }
              >
                <SessionGrid
                  panes={gridPanes()}
                  focused={wb().focusedId}
                  onFocus={(id) => setWb((w) => ({ ...w, focusedId: id }))}
                  onClose={close}
                  columns={wb().pinnedColumns}
                  tileOf={(id) => wb().panes.find((pane) => pane.id === id)}
                  onMove={(order) => setWb((w) => reorderPanes(w, order))}
                  onResize={(id, span) => setWb((w) => resizePane(w, id, span))}
                />
                <DevServerOffers
                  offers={devOffers().filter((offer) => gridPanes().some((pane) => pane.id === offer.sessionId))}
                  onOpen={acceptDevOffer}
                  onDismiss={(offer) => setDevOffers((list) => list.filter((item) => item !== offer))}
                />
              </Show>
            </Show>
          </Show>
        </main>
      </div>

      <RemoteSpaceDialog
        open={remoteOpen()}
        onClose={() => setRemoteOpen(false)}
        onConnect={(target) => void addRemoteSpace(target)}
      />

      <Show when={toast.text()}>
        {(text) => (
          <div data-slot="ade-toast" role="status" aria-live="polite">
            {text()}
          </div>
        )}
      </Show>

      <Show when={decisionsOpen()}>
        <DecisionsSheet
          hub={decisionsHub}
          start={choiceStart()}
          onDone={(_next, said) => {
            setDecisionsOpen(false)
            if (said) toast.show(said)
          }}
          onClose={() => setDecisionsOpen(false)}
          onOpenPanel={() => {
            setDecisionsOpen(false)
            openDecisionsPane()
          }}
        />
      </Show>

      <Show when={designOpen()}>
        <Suspense>
          <DesignSheet
            hub={designHub}
            start={choiceStart()}
            onDone={(_next, said) => {
              setDesignOpen(false)
              if (said) toast.show(said)
            }}
            onClose={() => setDesignOpen(false)}
            onOpenPanel={() => {
              setDesignOpen(false)
              openDesignPane()
            }}
          />
        </Suspense>
      </Show>

      <Show when={keyRequest() && keysHost()}>
        <KeyRequestDialog
          host={keysHost()!}
          agents={AGENTS}
          env={keyRequest()!.env}
          reason={keyRequest()!.reason}
          {...(keyRequest()!.asker ? { asker: keyRequest()!.asker } : {})}
          onClose={() => setKeyRequest(undefined)}
        />
      </Show>

      <CommandPalette
        open={paletteOpen()}
        commands={allCommands()}
        onRun={runCommand}
        onClose={() => setPaletteOpen(false)}
        platform={platform}
        emptyLabel={t("palette.empty")}
      />

      {/*
        ADE's one settings panel.
        The plugins used to be a card in the sidebar, between the file tree
        and the screenshot tray — a list of what is loaded, sitting in the
        column meant for projects and files. They are configuration, so they
        are here, in the same rail as everything else configurable. One
        panel, one gear, one answer to "where are the settings".
      */}
      <Show when={voiceSettingsOpen()}>
        <Suspense>
          <SettingsSheet
            onClose={closeVoiceSettings}
            initialTarget={voiceSettingsSection()}
            version={installedVersion()}
            onCheckUpdates={() => void checkForUpdates()}
            voiceEngine={voiceEngine}
            voiceSettings={voiceSettings()}
            onVoiceSettingsChange={handleVoiceSettingsChange}
            shortcutRefusals={shortcutRefusals()}
            shortcutsNote={shortcutsNote({
              notClaimed: shortcutsNotClaimed(),
              xaiKeyMasked: xaiKeyMasked(),
              unreadable: xaiKeyUnreadable(),
            })}
            onOpenVoiceSource={(voice) => void getHost().then((host) => host?.ttsOpenVoiceSource?.(voice))}
            naturalVoiceError={voiceError()}
            naturalVoiceDownloading={voiceDownloading()}
            naturalVoiceInstalled={voiceInstalled()}
            onDownloadNaturalVoice={() => void downloadNaturalVoice()}
            naturalVoiceProgress={piperProgress() ?? undefined}
            onCancelInstall={(provider) =>
              void (provider === "kokoro"
                ? kokoro.cancel()
                : getHost().then((host) => host?.ttsInstallCancel?.(provider)))
            }
            kokoroPack={kokoroPack()}
            onInstallKokoro={() => void kokoro.install()}
            onDeleteKokoro={() => void kokoro.remove()}
            onTestVoice={testReplyVoice}
            maiBlocked={maiBlocked()}
            onRetryMai={() => maiSpeaker.retry()}
            xaiKeyMasked={xaiKeyMasked()}
            streamState={streamState()}
            onRetryStream={() => {
              voiceEngine.retryStream()
              setStreamState({ kind: "ready" })
            }}
            testIdentity={testBuild}
            bindings={bindings}
            voiceSettingsNotice={voiceSettingsNotice()}
            themeState={themeState}
            glassStatus={glassStatus}
            project={project}
            wb={wb}
            setWb={setWb}
            hookHost={hookHost}
            hookStates={hookStates}
            refreshHooks={refreshHooks}
            openLoginSession={(runner) => openLoginSession(runner)}
            keysHost={keysHost}
            voiceKeyConflict={voiceKeyConflict() ? answerVoiceKeyConflict : undefined}
            onManageKeys={() => {
              // Through undefined, so asking twice for the same tab still moves the sheet.
              setVoiceSettingsSection(undefined)
              setVoiceSettingsSection("agents/keys")
            }}
            extensionsIo={extensionsIo}
            pluginRuntime={pluginRuntime}
            openGuide={openGuide}
            askYesNo={askYesNo}
            record={{
              quality: recordQuality,
              onQuality: applyRecordQuality,
              mic: recordMic,
              onMic: applyRecordMic,
              dir: recordDir,
              onPickFolder: () => void pickRecordDir(),
              onExport: () => void exportLastTake(),
              exporting,
              exportProgress,
              exportWaiting,
              onCancelExport: cancelExport,
            }}
            updates={{
              checking: checkingUpdate,
              available: latestUpdate,
              onInstall: () => {
                const update = latestUpdate()
                if (!update) return
                // The dialog takes the window over: the sheet steps aside so the two never stack.
                closeVoiceSettings()
                installUpdate(update.url)
              },
            }}
          />
        </Suspense>
      </Show>

      {/*
        Last in the shell, so it paints over the grid without being inside it.
        The target is named rather than implied: dictation lands in the focused
        pane, and a widget that transcribed into a session the user had stopped
        looking at would be a surprise every time.
      */}
      <VoiceHud
        engine={voiceEngine}
        naturalVoiceError={voiceError()}
        target={(() => {
          const focused = wb().panes.find((pane) => pane.id === wb().focusedId)
          return focused?.title
        })()}
        onCycleTarget={() => {
          const sessionPanes = wb().panes.filter((p) => !isPanelPane(p))
          if (sessionPanes.length <= 1) return
          const currentIndex = sessionPanes.findIndex((p) => p.id === wb().focusedId)
          const nextIndex = (currentIndex + 1) % sessionPanes.length
          const nextPane = sessionPanes[nextIndex]
          if (nextPane) {
            setWb((w) => ({ ...w, focusedId: nextPane.id }))
          }
        }}
        onOpenSettings={() => {
          setVoiceSettingsSection("voice-sec-mode")
          setVoiceSettingsOpen(true)
        }}
      />

      {/* S33: the agent speaks through its own sphere, over the workspace. */}
      <AgentOrb
        engine={voiceEngine}
        meter={playbackMeter}
        stage={() => document.querySelector('[data-slot="ade-main"]')}
      />
    </div>
  )
}

/**
 * The mark for one entry of the multiframe menu.
 *
 * Drawn here rather than in `new-pane.ts` because a glyph is a component and
 * that module has to stay importable under `bun test`, where a `.tsx` is not.
 */
function NewPaneGlyph(props: { kind: NewPaneItem["glyph"] }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="14"
      height="14"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
    >
      <Show when={props.kind === "session"}>
        <rect x="1.8" y="3" width="12.4" height="10" rx="1.6" />
        <path d="M4.4 6.6l2 1.9-2 1.9M8.4 10.4h3.2" stroke-linecap="round" stroke-linejoin="round" />
      </Show>
      <Show when={props.kind === "browser"}>
        <rect x="1.8" y="3" width="12.4" height="10" rx="1.6" />
        <path d="M1.8 6.2h12.4M4 4.6h.01M5.9 4.6h.01" stroke-linecap="round" />
      </Show>
      <Show when={props.kind === "video"}>
        <rect x="1.8" y="3.4" width="12.4" height="9.2" rx="1.6" />
        <path d="M6.6 6.4l3.8 2.2-3.8 2.2z" stroke-linejoin="round" />
      </Show>
      <Show when={props.kind === "app"}>
        <rect x="4.2" y="1.5" width="7.6" height="13" rx="1.6" />
        <path d="M7 12.4h2" stroke-linecap="round" />
      </Show>
      <Show when={props.kind === "model"}>
        <path d="M8 1.8l5.6 3.1v6.2L8 14.2l-5.6-3.1V4.9z" stroke-linejoin="round" />
        <path d="M2.4 4.9L8 8l5.6-3.1M8 8v6.2" stroke-linejoin="round" />
      </Show>
      <Show when={props.kind === "decisions"}>
        <path d="M8 1.8v3.4M8 5.2L3.2 9.4M8 5.2l4.8 4.2" stroke-linecap="round" stroke-linejoin="round" />
        <circle cx="3.2" cy="11.6" r="2.2" />
        <circle cx="12.8" cy="11.6" r="2.2" />
      </Show>
      <Show when={props.kind === "design"}>
        <path d="M11.5 2.5l2 2-7.5 7.5H4v-2l7.5-7.5z" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M10 4l2 2" stroke-linecap="round" />
      </Show>
      <Show when={props.kind === "raguverse"}>
        <path d="M2 14V7l3-2v9M5 14V4l4-2v12M9 14V6l5 2v6M1.5 14h13" stroke-linecap="round" stroke-linejoin="round" />
      </Show>
    </svg>
  )
}
