import { handleScheduleImageAnalyze, handleScheduleImageApply } from "./schedule-image-import";
import {createOtwPlayMemberSubmissionService} from "./member-submissions";
import { createMultiviewChannelHandler } from "../features/multiview";
import { createMultiviewServiceForEnv } from "./multiview";
import { getWorkerSiteResources, getWorkerSiteDefinition } from "../platform/site";
import { createSiteContentHandler } from "../features/seo";
import { createSiteSeoDependencies } from "./site-seo";
import { apiRoutes } from "@contracts/api-routes";
import { readSitePublicationStatus } from "./site-publication";
import { createAiReviewHandler, createAiBatchHandler, createWorkQueueHandler } from "../features/otw-play";
import { createOtwPlayWorkQueueService } from "./work-queue";
import { buildLiveScheduleWriter, buildCollectorWriter } from "./schedule-writers";
import { createOtwPlayAiReviewService, createOtwPlayAiBatchService } from "./ai-review";
import { createAuthStatusHandler } from "../features/auth";
import { handleAsset,handleProtectedAssetReference, buildAssetFileStore } from "./assets";
import {
  createHandleAdminAuditLogs,
  D1AdminAuditLogReader,
} from "../features/audit";
import {
  buildChzzkApplication, createChzzkHistoryHandler, D1AdminChzzkHistoryReader,
  createChzzkMediaHandler,
  createLiveScheduleAutoFillHandler,
  createLiveStatusHandler,
} from "../features/chzzk";
import {
  createHandleDDays,
  D1DDayRepository,
} from "../features/ddays";
import {
  createD1MemberPostsApplication,
  createMemberPostsHandler,
} from "../features/member-posts";
import {
  createHandleMembers,
  D1MemberReader,
} from "../features/members";
import {
  CloudflarePublicCatalogCache,
  D1PlaylistRepository,
  D1DefaultPlaylistSettingsRepository,
  PlaylistService,
  createPlaylistHandler,
  CloudflarePlayTelemetryWriter,
  createAdminCatalogHandler,
  createPublicCatalogEtag,
  createPublicCatalogHandler,
  D1SourceHealthRepository,
  D1PublicCatalogReader,
  PublicCatalogService,
  SourceHealthService,
  YouTubeOtwPlayMetadataReader,
  withPlayOperationsTelemetry,
  createMemberSubmissionHandler,
  createIngestionHandler,
  createChannelMonitorHandler,
  createWebsubAdminHandler,
  createWebsubCallbackHandler,
} from "../features/otw-play";
import { createOtwPlayIngestionService } from "./ingestion";
import { createOtwPlayChannelMonitorService } from "./channel-monitors";
import { createOtwPlayAdminCatalogService } from "./admin-catalog";
import {
  collectNaverCafePostsForSources,
  createD1NaverCafeApplication,
  createNaverCafeHandler,
  readStoredNaverCafePostsForSources,
} from "../features/naver-cafe";
import {
  createHandleNotices,
  D1NoticeGateway,
  NoticeUseCases,
} from "../features/notices";
import {
  createD1OperationsApplication,
  createOperationsHandler,
} from "../features/operations";
import {
  createManualAutoUpdateHandler,
  createPendingScheduleCommandHandler,
  createPendingScheduleQueryHandler,
  createScheduleRequestHandler,
  createScheduleInputModeHandler,
  createUpdateLogHandler,
  createLiveScheduleAutoFillService,
  D1ManualAutoUpdateAdapter,
  D1PendingBulkAudit,
  D1PendingScheduleQuery,
  D1PendingScheduleRepository,
  D1ScheduleQueryRepository,
  D1ScheduleInputModeRepository,
  D1ScheduleWriteRepository,
  DrizzleUpdateLogRepository,
  ManualAutoUpdateService,
  PendingScheduleQueryService,
  PendingScheduleService,
  PublicScheduleWritePolicy,
  ScheduleService,
  UpdateLogService,
} from "../features/schedules";
import {
  buildXPostsApplication,
  createManualXCollectionHandler,
  createXPostsHandler,
  createXActivityHandler,
  createXCollectionHandler,
  xPostFeedService,
} from "../features/x-posts";
import { buildXActivityService } from "./x-activity";
import { buildXCollectionApplication } from "./x-collection";
import {
  buildYouTubeApplication, createYouTubeHistoryHandler, D1AdminYouTubeHistoryReader,
  createKirinukiHandler,
  createYouTubeHandler,
} from "../features/youtube";
import {
  createHandleScheduleBoard,
  D1ScheduleBoardReader,
} from "../features/schedule-board";
import {
  createAdminSettingsHandler,
  DrizzleSettingsAudit,
  DrizzleSettingsRepository,
  SettingsService,
} from "../features/configuration";
import { getDb } from "../platform/db";
import { insertAdminAuditLog } from "../platform/http-helpers";
import { ScheduledRunClient } from "../platform/scheduled-jobs";
import {
  createRouteRegistry,
  type WorkerRouteDefinition,
  type WorkerRouteMethodContract,
} from "./route-registry";

const PUBLIC_NO_STORE = {
  auth: "public",
  cache: "no-store",
  successStatus: 200,
} as const;
const ADMIN_NO_STORE = {
  auth: "admin",
  cache: "no-store",
  successStatus: 200,
} as const;
const PUBLIC_MEDIA_CACHE = "no-store";

const handleScheduleRequest = createScheduleRequestHandler(
  (env, includeArchived) =>
    new ScheduleService(
      new D1ScheduleQueryRepository(env.otw_db, includeArchived, getWorkerSiteResources(env).site.id),
      new D1ScheduleWriteRepository(env.otw_db, getWorkerSiteResources(env).site.id),
      new PublicScheduleWritePolicy(env.otw_db, getWorkerSiteResources(env).site.id),
    ),
);
const handlePendingScheduleCommand = createPendingScheduleCommandHandler(
  (env) =>
    new PendingScheduleService(
      new D1PendingScheduleRepository(env.otw_db),
      new D1PendingBulkAudit(env.otw_db),
    ),
);
const handlePendingScheduleQuery = createPendingScheduleQueryHandler(
  (env) =>
    new PendingScheduleQueryService(
      new D1PendingScheduleQuery(env.otw_db),
    ),
);
const handleManualAutoUpdate = createManualAutoUpdateHandler(
  (env) =>
    new ManualAutoUpdateService(
      new D1ManualAutoUpdateAdapter(getDb(env), env.otw_db, buildCollectorWriter(env)),
    ),
  (env, actor, idempotencyKey) =>
    new ScheduledRunClient(env).createManualRun(
      "schedule_auto_update",
      actor,
      idempotencyKey,
    ),
);
const handleUpdateLogs = createUpdateLogHandler(
  (env) =>
    new UpdateLogService(new DrizzleUpdateLogRepository(getDb(env))),
);
const handleAdminSettings = createAdminSettingsHandler(
  (env) =>
    new SettingsService(
      new DrizzleSettingsRepository(getDb(env)),
      new DrizzleSettingsAudit(getDb(env)),
    ),
);
const handleAuthStatus = createAuthStatusHandler();
const handleAdminAuditLogs = createHandleAdminAuditLogs(
  (env) => new D1AdminAuditLogReader(getDb(env)),
);
const handleDDays = createHandleDDays(
  (env, includeArchived) => new D1DDayRepository(getDb(env), includeArchived, getWorkerSiteResources(env).site.id),
);
const handleMembers = createHandleMembers(
  (env, includeArchived) => new D1MemberReader(getDb(env), env.ASSET_BUCKET, includeArchived, getWorkerSiteResources(env).site.id),
);
const handleOtwPlayPlaylists = createPlaylistHandler(env => {
  const reader = new D1PublicCatalogReader(env.otw_db, getWorkerSiteResources(env).site.id);
  return new PlaylistService(new PublicCatalogService(reader, new CloudflarePublicCatalogCache(getWorkerSiteResources(env).site)), reader, new D1PlaylistRepository(env.otw_db), new D1DefaultPlaylistSettingsRepository(env.otw_db));
});
const resolvePlayTelemetry = (env: Parameters<typeof getDb>[0]) =>
  new CloudflarePlayTelemetryWriter(env.OTW_PLAY_ANALYTICS);
const handleOtwPlayPublicCatalog = createPublicCatalogHandler(
  (env) => {
    const reader = new D1PublicCatalogReader(env.otw_db, getWorkerSiteResources(env).site.id);
    return {
      service: new PublicCatalogService(reader, new CloudflarePublicCatalogCache(getWorkerSiteResources(env).site)),
      beginReadObservation: () => reader.beginReadObservation(),
      readDiagnostics: () => reader.getReadObservation(),
    };
  },
  createPublicCatalogEtag,
  resolvePlayTelemetry,
);
const handleOtwPlayAdminCatalogCore = createAdminCatalogHandler(
  createOtwPlayAdminCatalogService,
  (env) =>
    new SourceHealthService(
      new D1SourceHealthRepository(env.otw_db, getWorkerSiteResources(env).site.id),
      new YouTubeOtwPlayMetadataReader(env.YOUTUBE_API_KEY, fetch, {
        db: env.otw_db,
        priority: "core",
        origin: "otw_play_admin_preflight",
        siteId:getWorkerSiteResources(env).site.id,
      }),
    ),
);
const handleOtwPlayAdminCatalog = withPlayOperationsTelemetry(
  handleOtwPlayAdminCatalogCore,
  resolvePlayTelemetry,
);
const handleOtwPlayMemberSubmissionsCore = createMemberSubmissionHandler(createOtwPlayMemberSubmissionService);
const handleOtwPlayMemberSubmissions = withPlayOperationsTelemetry(
  handleOtwPlayMemberSubmissionsCore,
  resolvePlayTelemetry,
);
const handleOtwPlayIngestion = withPlayOperationsTelemetry(
  createIngestionHandler(createOtwPlayIngestionService, isOtwPlayAiExecutionAvailable),
  resolvePlayTelemetry,
);
const handleOtwPlayAiReview = createAiReviewHandler(createOtwPlayAiReviewService);
const handleOtwPlayAiBatch = createAiBatchHandler(createOtwPlayAiBatchService);
const handleOtwPlayWorkQueue = createWorkQueueHandler(createOtwPlayWorkQueueService);
const handleOtwPlayChannelMonitors = withPlayOperationsTelemetry(
  createChannelMonitorHandler(createOtwPlayChannelMonitorService),
  resolvePlayTelemetry,
);
const handleOtwPlayWebsubCallback = withPlayOperationsTelemetry(
  createWebsubCallbackHandler(),
  resolvePlayTelemetry,
);
const handleOtwPlayWebsubAdmin = withPlayOperationsTelemetry(
  createWebsubAdminHandler(),
  resolvePlayTelemetry,
);
const handleNotices = createHandleNotices(
  (env, includeArchived) =>
    new NoticeUseCases(
      new D1NoticeGateway(getDb(env), env.ASSET_BUCKET, includeArchived, env.ASSET_BUCKET?buildAssetFileStore(env):undefined, getWorkerSiteResources(env).site.id),
    ),
);
const handleScheduleBoard = createHandleScheduleBoard(
  (env, includeArchived) => new D1ScheduleBoardReader(getDb(env), includeArchived, getWorkerSiteResources(env).site.id),
);
const handleNaverCafe = createNaverCafeHandler({
  getApplication: createD1NaverCafeApplication,
  getSite: getWorkerSiteDefinition,
});
const handleOperations = createOperationsHandler({
  getApplication: (env) =>
    createD1OperationsApplication(
      env,
      collectNaverCafePostsForSources,
    ),
});
const handleXPosts = createXPostsHandler(buildXPostsApplication);
const handleXActivity = createXActivityHandler(buildXActivityService);
const handleXCollection = createXCollectionHandler(buildXCollectionApplication);
const handleManualXCollection = createManualXCollectionHandler(
  (env, actor, idempotencyKey, scope, provider) =>
    new ScheduledRunClient(env).createManualRun(
      "x_collection",
      actor,
      idempotencyKey,
      scope === "pending" || provider ? { ...(scope === "pending" ? { xCollectionScope: "pending" } : {}), ...(provider ? { xCollectionProvider: provider } : {}) } : undefined,
    ),
);
const handleMemberPosts = createMemberPostsHandler({
  getMemberPosts: (env) =>
    createD1MemberPostsApplication(
      env,
      xPostFeedService,
      readStoredNaverCafePostsForSources,
    ),
});
const buildChzzkRouteApplication = (env: Parameters<
  typeof buildChzzkApplication
>[0]) => {
  const database = getDb(env);
  const liveScheduleAutoFill =
    createLiveScheduleAutoFillService(database,buildLiveScheduleWriter(env));
  return buildChzzkApplication(env, {
    autoFillLiveSchedules: (items) =>
      liveScheduleAutoFill.run(items),
    writeAutoFillAudit: (input) =>
      insertAdminAuditLog(database, {
        eventType: "live_schedule.auto_fill",
        resourceType: "schedule",
        action: "auto_fill",
        status: input.feedback?.length ? input.updated > 0 ? "partial" : "skipped" : "success",
        actorId: input.actorId,
        actorName: input.actorName,
        actorIp: input.actorIp,
        targetCount: input.channelIds.length,
        successCount: input.updated,
        failureCount: 0,
        detail: { channelIds: input.channelIds, ...(input.feedback?.length ? { feedback: input.feedback } : {}) },
      }),
  });
};
const handleLiveStatus = createLiveStatusHandler(
  buildChzzkRouteApplication,
);
const handleLiveScheduleAutoFill =
  createLiveScheduleAutoFillHandler(buildChzzkRouteApplication);
const handleVods = createChzzkMediaHandler(buildChzzkRouteApplication);
const handleYouTubeHistory = createYouTubeHistoryHandler(env => new D1AdminYouTubeHistoryReader(env.otw_db));
const handleChzzkHistory = createChzzkHistoryHandler(env => new D1AdminChzzkHistoryReader(env.otw_db));
const handleYouTube = createYouTubeHandler(buildYouTubeApplication);
const handleKirinuki = createKirinukiHandler(buildYouTubeApplication);

const methods = (
  ...contracts: WorkerRouteMethodContract[]
): readonly WorkerRouteMethodContract[] => contracts;

const get = (
  contract: Omit<WorkerRouteMethodContract, "method">,
): WorkerRouteMethodContract => ({ method: "GET", ...contract });
const post = (
  contract: Omit<WorkerRouteMethodContract, "method">,
): WorkerRouteMethodContract => ({ method: "POST", ...contract });
const put = (
  contract: Omit<WorkerRouteMethodContract, "method">,
): WorkerRouteMethodContract => ({ method: "PUT", ...contract });
const patch = (
  contract: Omit<WorkerRouteMethodContract, "method">,
): WorkerRouteMethodContract => ({ method: "PATCH", ...contract });
const del = (
  contract: Omit<WorkerRouteMethodContract, "method">,
): WorkerRouteMethodContract => ({ method: "DELETE", ...contract });
const head = (
  contract: Omit<WorkerRouteMethodContract, "method">,
): WorkerRouteMethodContract => ({ method: "HEAD", ...contract });

const handleMultiviewChannels = createMultiviewChannelHandler(createMultiviewServiceForEnv);
const routeDefinitions: readonly WorkerRouteDefinition[] = [
  { id: "multiview.channels", owner: "multiview", path: apiRoutes.multiview.channels.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 }), post({ auth: "member-policy", cache: "no-store", successStatus: 200 })), handler: handleMultiviewChannels },
  { id: "multiview.channel", owner: "multiview", path: apiRoutes.multiview.channel.pattern,
    methods: methods(del({ auth: "member-policy", cache: "no-store", successStatus: 200 })), handler: handleMultiviewChannels },
  { id: "multiview.live-status", owner: "multiview", path: apiRoutes.multiview.liveStatus.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })), handler: handleMultiviewChannels },
  { id: "publication.status", owner: "auth", path: apiRoutes.publication.status.pattern,
    methods: methods(get({ auth: "optional", cache: "no-store", successStatus: 200 }), head({ auth: "optional", cache: "no-store", successStatus: 200 })),
    handler: readSitePublicationStatus },
  { id: "seo.site-content", owner: "seo", path: apiRoutes.siteContent.read.pattern,
    methods: methods(get({ auth: "public", cache: "route-policy", successStatus: 200 })),
    handler: createSiteContentHandler((env,request) => createSiteSeoDependencies(env,request.headers.has("Authorization") || request.headers.has("Cookie")).content) },
  {
    id: "auth.admin-status",
    owner: "auth",
    path: apiRoutes.auth.adminStatus.pattern,
    methods: methods(get({
      auth: "optional",
      cache: "no-store",
      successStatus: 200,
    })),
    handler: handleAuthStatus,
  },
  {
    id: "assets.protected-reference",
    owner: "assets",
    path: apiRoutes.assets.protectedReference.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleProtectedAssetReference,
  },
  {
    id: "assets.get",
    owner: "assets",
    path: apiRoutes.assets.object.pattern,
    methods: methods(
      get({
        auth: "public",
        cache: "no-store",
        successStatus: 200,
      }),
      head({
        auth: "public",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleAsset,
  },
  {
    id: "chzzk.live-status",
    owner: "chzzk",
    path: apiRoutes.chzzk.liveStatus.pattern,
    methods: methods(get({
      auth: "public",
      cache: "no-store",
      successStatus: 200,
    })),
    handler: handleLiveStatus,
  },
  {
    id: "chzzk.vods",
    owner: "chzzk",
    path: apiRoutes.chzzk.vods.pattern,
    methods: methods(
      get({ auth: "public", cache: PUBLIC_MEDIA_CACHE, successStatus: 200 }),
    ),
    handler: handleVods,
  },
  {
    id: "chzzk.clips",
    owner: "chzzk",
    path: apiRoutes.chzzk.clips.pattern,
    methods: methods(
      get({ auth: "public", cache: PUBLIC_MEDIA_CACHE, successStatus: 200 }),
    ),
    handler: handleVods,
  },
  {
    id: "youtube.history", owner: "youtube", path: apiRoutes.youtube.history.pattern, methods: methods(get(ADMIN_NO_STORE)), handler: handleYouTubeHistory,
  },
  {
    id: "chzzk.history", owner: "chzzk", path: apiRoutes.chzzk.history.pattern, methods: methods(get(ADMIN_NO_STORE)), handler: handleChzzkHistory,
  },
  {
    id: "youtube.vods",
    owner: "youtube",
    methods: methods(get(PUBLIC_NO_STORE)),
    path: apiRoutes.youtube.vods.pattern,
    handler: handleYouTube,
  },
  {
    id: "youtube.videos",
    owner: "youtube",
    path: apiRoutes.youtube.videos.pattern,
    methods: methods(
      get({ auth: "public", cache: PUBLIC_MEDIA_CACHE, successStatus: 200 }),
    ),
    handler: handleYouTube,
  },
  {
    id: "youtube.shorts",
    owner: "youtube",
    path: apiRoutes.youtube.shorts.pattern,
    methods: methods(
      get({ auth: "public", cache: PUBLIC_MEDIA_CACHE, successStatus: 200 }),
    ),
    handler: handleYouTube,
  },
  {
    id: "youtube.feed-status",
    owner: "youtube",
    path: apiRoutes.youtube.feedStatus.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleYouTube,
  },
  {
    id: "youtube.kirinuki-channels",
    owner: "youtube",
    path: apiRoutes.youtube.kirinukiChannels.pattern,
    methods: methods(
      get(ADMIN_NO_STORE),
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
      del(ADMIN_NO_STORE),
    ),
    handler: handleKirinuki,
  },
  {
    id: "youtube.kirinuki-videos",
    owner: "youtube",
    path: apiRoutes.youtube.kirinukiVideos.pattern,
    methods: methods(
      get({ auth: "public", cache: PUBLIC_MEDIA_CACHE, successStatus: 200 }),
    ),
    handler: handleKirinuki,
  },
  {
    id: "members.list",
    owner: "members",
    path: apiRoutes.members.collection.pattern,
    methods: methods(
      get({
        auth: "public",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleMembers,
  },
  {
    id: "members.profile",
    owner: "members",
    path: apiRoutes.members.profile.pattern,
    methods: methods(get(PUBLIC_NO_STORE)),
    handler: handleMembers,
  },
  {
    id: "otw-play.config",
    owner: "otw-play",
    path: apiRoutes.otwPlay.config.pattern,
    methods: methods(
      get({
        auth: "public",
        cache: "public, max-age=60, s-maxage=1800; auth/cookie => no-store",
        successStatus: 200,
      }),
    ),
    handler: handleOtwPlayPublicCatalog,
  },
  {
    id: "otw-play.catalog",
    owner: "otw-play",
    path: apiRoutes.otwPlay.catalog.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleOtwPlayPublicCatalog,
  },
  {
    id: "otw-play.members",
    owner: "otw-play",
    path: apiRoutes.otwPlay.members.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })),
    handler: handleOtwPlayPublicCatalog,
  },
  {
    id: "otw-play.memberSongbook",
    owner: "otw-play",
    path: apiRoutes.otwPlay.memberSongbook.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })),
    handler: handleOtwPlayPublicCatalog,
  },
  {
    id: "otw-play.facets",
    owner: "otw-play",
    path: apiRoutes.otwPlay.facets.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleOtwPlayPublicCatalog,
  },
  {
    id: "otw-play.song",
    owner: "otw-play",
    path: apiRoutes.otwPlay.song.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleOtwPlayPublicCatalog,
  },
  {
    id: "otw-play.admin.playlists.defaults", owner: "otw-play",
    path: apiRoutes.otwPlay.admin.playlistDefaults.pattern,
    methods: methods(get({ auth: "admin", cache: "no-store", successStatus: 200 })), handler: handleOtwPlayPlaylists,
  },
  {
    id: "otw-play.admin.playlists.default", owner: "otw-play",
    path: apiRoutes.otwPlay.admin.playlistDefault.pattern,
    methods: methods(get({ auth: "admin", cache: "no-store", successStatus: 200 }),
      { method: "PUT", auth: "admin", cache: "no-store", successStatus: 200 }), handler: handleOtwPlayPlaylists,
  },
  {
    id: "otw-play.playlists.defaults",
    owner: "otw-play",
    path: apiRoutes.otwPlay.playlistDefaults.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })),
    handler: handleOtwPlayPlaylists,
  },
  {
    id: "otw-play.performances",
    owner: "otw-play",
    path: apiRoutes.otwPlay.performances.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })),
    handler: handleOtwPlayPlaylists,
  },
  {
    id: "otw-play.performances.resolve",
    owner: "otw-play",
    path: apiRoutes.otwPlay.resolvePerformances.pattern,
    methods: methods(post({ auth: "member-policy", cache: "no-store", successStatus: 200 })),
    handler: handleOtwPlayPlaylists,
  },
  {
    id: "otw-play.playlists.mine",
    owner: "otw-play",
    path: apiRoutes.otwPlay.myPlaylists.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 }), post({ auth: "member-policy", cache: "no-store", successStatus: 201 })),
    handler: handleOtwPlayPlaylists,
  },
  {
    id: "otw-play.playlists.owned",
    owner: "otw-play",
    path: apiRoutes.otwPlay.myPlaylist.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
      { method: "PUT", auth: "member-policy", cache: "no-store", successStatus: 200 },
      { method: "DELETE", auth: "member-policy", cache: "no-store", successStatus: 200 }),
    handler: handleOtwPlayPlaylists,
  },
  {
    id: "otw-play.performance",
    owner: "otw-play",
    path: apiRoutes.otwPlay.performance.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleOtwPlayPublicCatalog,
  },
  {
    id: "otw-play.youtube-webhook",
    owner: "otw-play",
    path: apiRoutes.otwPlay.youtubeWebhook.pattern,
    methods: methods(
      get(PUBLIC_NO_STORE),
      post({
        auth: "public-write",
        cache: "no-store",
        successStatus: 204,
      }),
    ),
    handler: handleOtwPlayWebsubCallback,
  },
  {
    id: "otw-play.submission.preflight",
    owner: "otw-play",
    path: apiRoutes.otwPlay.submissions.preflight.pattern,
    methods: methods(
      post({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
    ),
    handler: handleOtwPlayMemberSubmissions,
  },
  {
    id: "otw-play.submission.artists",
    owner: "otw-play",
    path: apiRoutes.otwPlay.submissions.artists.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })),
    handler: handleOtwPlayMemberSubmissions,
  },
  {
    id: "otw-play.submission.create",
    owner: "otw-play",
    path: apiRoutes.otwPlay.submissions.create.pattern,
    methods: methods(
      post({ auth: "member-policy", cache: "no-store", successStatus: 201 }),
    ),
    handler: handleOtwPlayMemberSubmissions,
  },
  {
    id: "otw-play.submission.mine",
    owner: "otw-play",
    path: apiRoutes.otwPlay.submissions.mine.pattern,
    methods: methods(
      get({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
    ),
    handler: handleOtwPlayMemberSubmissions,
  },
  {
    id: "otw-play.submission.detail",
    owner: "otw-play",
    path: apiRoutes.otwPlay.submissions.detail.pattern,
    methods: methods(
      get({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
      patch({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
    ),
    handler: handleOtwPlayMemberSubmissions,
  },
  {
    id: "otw-play.submission.withdraw",
    owner: "otw-play",
    path: apiRoutes.otwPlay.submissions.withdraw.pattern,
    methods: methods(
      post({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
    ),
    handler: handleOtwPlayMemberSubmissions,
  },
  {
    id: "otw-play.admin.review-items", owner: "otw-play", path: apiRoutes.otwPlay.admin.reviewItems.pattern,
    methods: methods(get(ADMIN_NO_STORE)), handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.review-item", owner: "otw-play", path: apiRoutes.otwPlay.admin.reviewItem.pattern,
    methods: methods(del(ADMIN_NO_STORE)), handler: handleOtwPlayIngestion,
  },
  { id: "otw-play.admin.ai-batches", owner: "otw-play", path: apiRoutes.otwPlay.admin.aiReviewBatches.pattern, methods: methods(get(ADMIN_NO_STORE), post({ ...ADMIN_NO_STORE, successStatus: 202 })), handler: handleOtwPlayAiBatch },
  { id: "otw-play.admin.work-queues", owner: "otw-play", path: apiRoutes.otwPlay.admin.workQueues.pattern, methods: methods(get(ADMIN_NO_STORE), post({ ...ADMIN_NO_STORE, successStatus: 202 })), handler: handleOtwPlayWorkQueue },
  { id: "otw-play.admin.work-queue-command", owner: "otw-play", path: apiRoutes.otwPlay.admin.workQueueCommand.pattern, methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })), handler: handleOtwPlayWorkQueue },
  { id: "otw-play.admin.work-batch", owner: "otw-play", path: apiRoutes.otwPlay.admin.workBatch.pattern, methods: methods(get(ADMIN_NO_STORE)), handler: handleOtwPlayWorkQueue },
  { id: "otw-play.admin.work-batch-command", owner: "otw-play", path: apiRoutes.otwPlay.admin.workBatchCommand.pattern, methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })), handler: handleOtwPlayWorkQueue },
  { id: "otw-play.admin.work-item", owner: "otw-play", path: apiRoutes.otwPlay.admin.workItem.pattern, methods: methods(patch(ADMIN_NO_STORE)), handler: handleOtwPlayWorkQueue },
  { id: "otw-play.admin.ai-batch-preview", owner: "otw-play", path: apiRoutes.otwPlay.admin.aiReviewBatchPreview.pattern, methods: methods(post(ADMIN_NO_STORE)), handler: handleOtwPlayAiBatch },
  { id: "otw-play.admin.ai-batch", owner: "otw-play", path: apiRoutes.otwPlay.admin.aiReviewBatch.pattern, methods: methods(get(ADMIN_NO_STORE)), handler: handleOtwPlayAiBatch },
  { id: "otw-play.admin.ai-batch-retry", owner: "otw-play", path: apiRoutes.otwPlay.admin.aiReviewBatchRetry.pattern, methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })), handler: handleOtwPlayAiBatch },
  { id: "otw-play.admin.ai-draft", owner: "otw-play", path: apiRoutes.otwPlay.admin.aiReviewDraft.pattern, methods: methods(get(ADMIN_NO_STORE)), handler: handleOtwPlayAiBatch },
  { id: "otw-play.admin.ai-reviews", owner: "otw-play", path: apiRoutes.otwPlay.admin.aiReviews.pattern, methods: methods(get(ADMIN_NO_STORE), post({ ...ADMIN_NO_STORE, successStatus: 202 })), handler: handleOtwPlayAiReview },
  { id: "otw-play.admin.ai-review", owner: "otw-play", path: apiRoutes.otwPlay.admin.aiReview.pattern, methods: methods(get(ADMIN_NO_STORE)), handler: handleOtwPlayAiReview },
  {
    id: "otw-play.admin.import-budget",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.importBudget.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-resume",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.importResume.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-jobs.list",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.importJobs.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.playlist-import.preflight",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.playlistImportPreflight.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.playlist-import.create",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.playlistImports.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-job.read",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.importJob.pattern,
    methods: methods(get(ADMIN_NO_STORE), del(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-job.items",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.importJobItems.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-candidate.update",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.importCandidate.pattern,
    methods: methods(patch(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-candidate.convert",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.convertImportCandidate.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-job.convert",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.convertImportJob.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-job.ignore",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.ignoreImportJobCandidates.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.import-job.retry",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.retryImportJob.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayIngestion,
  },
  {
    id: "otw-play.admin.channel-monitors.collection",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.channelMonitors.pattern,
    methods: methods(
      get(ADMIN_NO_STORE),
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
    ),
    handler: handleOtwPlayChannelMonitors,
  },
  {
    id: "otw-play.admin.channel-monitors.item",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.channelMonitor.pattern,
    methods: methods(patch(ADMIN_NO_STORE), del(ADMIN_NO_STORE)),
    handler: handleOtwPlayChannelMonitors,
  },
  {
    id: "otw-play.admin.channel-monitors.candidates",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.channelMonitorCandidates.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayChannelMonitors,
  },
  {
    id: "otw-play.admin.channel-monitors.reconcile",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.reconcileChannelMonitor.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayChannelMonitors,
  },
  {
    id: "otw-play.admin.channel-monitors.revoke-approval",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.revokeChannelMonitorApproval.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayChannelMonitors,
  },
  ...[
    {
      action: "subscribe",
      path: apiRoutes.otwPlay.admin.subscribeChannelMonitor.pattern,
    },
    {
      action: "renew",
      path: apiRoutes.otwPlay.admin.renewChannelMonitor.pattern,
    },
    {
      action: "unsubscribe",
      path: apiRoutes.otwPlay.admin.unsubscribeChannelMonitor.pattern,
    },
  ].map(
    ({ action, path }): WorkerRouteDefinition => ({
      id: `otw-play.admin.channel-monitors.${action}`,
      owner: "otw-play",
      path,
      methods: methods(post(ADMIN_NO_STORE)),
      handler: handleOtwPlayWebsubAdmin,
    }),
  ),
  {
    id: "otw-play.admin.channel-monitors.backfill",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.backfillChannelMonitor.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayChannelMonitors,
  },
  {
    id: "otw-play.admin.catalog",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.catalog.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.catalog-entry.preflight",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.catalogEntryPreflight.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.catalog-entry.create",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.catalogEntries.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 201 })),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.entities",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.entities.pattern,
    methods: methods(
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
    ),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.entity.delete",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.deleteEntity.pattern,
    methods: methods(del(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.songs",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.songs.pattern,
    methods: methods(
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
    ),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.song.delete",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.deleteSong.pattern,
    methods: methods(del(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.performances",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.performances.pattern,
    methods: methods(
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
    ),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.performance.delete",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.deletePerformance.pattern,
    methods: methods(del(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.performance.publish",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.publishPerformance.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.performance.withdraw",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.withdrawPerformance.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.submissions",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.submissions.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.submission.approve",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.approveSubmission.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.submission.reject",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.rejectSubmission.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.channel.lookup",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.channelLookup.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.channels",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.channels.pattern,
    methods: methods(
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
      del(ADMIN_NO_STORE),
    ),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.source-health",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.sourceHealth.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "otw-play.admin.source.recheck",
    owner: "otw-play",
    path: apiRoutes.otwPlay.admin.recheckSource.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleOtwPlayAdminCatalog,
  },
  {
    id: "schedule-board.read",
    owner: "schedule-board",
    path: apiRoutes.scheduleBoard.read.pattern,
    methods: methods(get(PUBLIC_NO_STORE)),
    handler: handleScheduleBoard,
  },
  {
    id: "schedules.input-mode",
    owner: "schedules",
    path: apiRoutes.schedules.inputMode.pattern,
    methods: methods(
      get({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
      put({ auth: "member-policy", cache: "no-store", successStatus: 200 }),
    ),
    handler: createScheduleInputModeHandler(env => new D1ScheduleInputModeRepository(env.otw_db)),
  },
  { id: "schedules.imageContext", owner: "schedules", path: apiRoutes.schedules.imageContext.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })), handler: handleScheduleImageApply },
  { id: "schedules.imageApply", owner: "schedules", path: apiRoutes.schedules.imageApply.pattern,
    methods: methods(post({ auth: "member-policy", cache: "no-store", successStatus: 200 })), handler: handleScheduleImageApply },
  { id: "schedules.imageResult", owner: "schedules", path: apiRoutes.schedules.imageResult.pattern,
    methods: methods(get({ auth: "member-policy", cache: "no-store", successStatus: 200 })), handler: handleScheduleImageApply },
  {
    id: "schedules.image-analyze",
    owner: "schedules",
    path: apiRoutes.schedules.imageAnalyze.pattern,
    methods: methods(post({ auth: "member-policy", cache: "no-store", successStatus: 200 })),
    handler: handleScheduleImageAnalyze,
  },
  {
    id: "schedules.collection",
    owner: "schedules",
    path: apiRoutes.schedules.collection.pattern,
    methods: methods(
      get(PUBLIC_NO_STORE),
      post({
        auth: "public-write",
        cache: "no-store",
        successStatus: 201,
      }),
      put({
        auth: "public-write",
        cache: "no-store",
        successStatus: 200,
      }),
      del({
        auth: "public-write",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleScheduleRequest,
  },
  {
    id: "schedules.save",
    owner: "schedules",
    path: apiRoutes.schedules.save.pattern,
    methods: methods(
      post({
        auth: "public-write",
        cache: "no-store",
        successStatus: 200,
      }),
    ),
    handler: handleScheduleRequest,
  },
  {
    id: "notices.collection",
    owner: "notices",
    path: apiRoutes.notices.collection.pattern,
    methods: methods(
      get(PUBLIC_NO_STORE),
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
      del(ADMIN_NO_STORE),
    ),
    handler: handleNotices,
  },
  {
    id: "notices.featured",
    owner: "notices",
    path: apiRoutes.notices.featured.pattern,
    methods: methods(put(ADMIN_NO_STORE)),
    handler: handleNotices,
  },
  {
    id: "notices.thumbnail",
    owner: "notices",
    path: apiRoutes.notices.thumbnail.pattern,
    methods: methods(
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      del(ADMIN_NO_STORE),
    ),
    handler: handleNotices,
  },
  {
    id: "notices.thumbnail-status",
    owner: "notices",
    path: apiRoutes.notices.thumbnailStatus.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleNotices,
  },
  {
    id: "notices.thumbnail-cleanup",
    owner: "notices",
    path: apiRoutes.notices.thumbnailCleanup.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleNotices,
  },
  {
    id: "ddays.collection",
    owner: "ddays",
    path: apiRoutes.ddays.collection.pattern,
    methods: methods(
      get({
        auth: "public",
        cache:
          "public, max-age=60, s-maxage=300, stale-while-revalidate=600; noCache=1 => no-store",
        successStatus: 200,
      }),
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
      del(ADMIN_NO_STORE),
    ),
    handler: handleDDays,
  },
  {
    id: "member-posts.read",
    owner: "member-posts",
    path: apiRoutes.memberPosts.read.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "visibility-dependent",
        successStatus: 200,
      }),
    ),
    handler: handleMemberPosts,
  },
  {
    id: "x-posts.config",
    owner: "x-posts",
    path: apiRoutes.xPosts.config.pattern,
    methods: methods(
      get({
        auth: "public",
        cache: "public, max-age=60",
        successStatus: 200,
      }),
    ),
    handler: handleXPosts,
  },
  {
    id: "x-posts.collection", owner: "x-posts", path: apiRoutes.xPosts.collection.pattern,
    methods: methods(get(ADMIN_NO_STORE), patch(ADMIN_NO_STORE)), handler: handleXCollection,
  },
  {
    id: "x-posts.activity", owner: "x-posts", path: apiRoutes.xPosts.activity.pattern,
    methods: methods(get(ADMIN_NO_STORE), post(ADMIN_NO_STORE), del(ADMIN_NO_STORE)), handler: handleXActivity,
  },
  {
    id: "x-posts.activity-webhook", owner: "x-posts", path: apiRoutes.xPosts.activityWebhook.pattern,
    methods: methods(get(PUBLIC_NO_STORE), post(PUBLIC_NO_STORE)), handler: handleXActivity,
  },
  {
    id: "x-posts.read",
    owner: "x-posts",
    path: apiRoutes.xPosts.read.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "visibility-dependent",
        successStatus: 200,
      }),
    ),
    handler: handleXPosts,
  },
  {
    id: "x-posts.redact",
    owner: "x-posts",
    path: apiRoutes.xPosts.redact.pattern,
    methods: methods(del(ADMIN_NO_STORE)),
    handler: handleXPosts,
  },
  {
    id: "x-posts.context",
    owner: "x-posts",
    path: apiRoutes.xPosts.context.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "visibility-dependent",
        successStatus: 200,
      }),
    ),
    handler: handleXPosts,
  },
  {
    id: "x-posts.history-posts",
    owner: "x-posts",
    path: apiRoutes.xPosts.historyPosts.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleXPosts,
  },
  {
    id: "x-posts.history-health",
    owner: "x-posts",
    path: apiRoutes.xPosts.historyHealth.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleXPosts,
  },
  {
    id: "naver-cafe.config",
    owner: "naver-cafe",
    path: apiRoutes.naverCafe.config.pattern,
    methods: methods(
      get({
        auth: "public",
        cache: "public, max-age=60",
        successStatus: 200,
      }),
    ),
    handler: handleNaverCafe,
  },
  {
    id: "naver-cafe.sources",
    owner: "naver-cafe",
    path: apiRoutes.naverCafe.sources.pattern,
    methods: methods(
      get(ADMIN_NO_STORE),
      post({ ...ADMIN_NO_STORE, successStatus: 201 }),
      put(ADMIN_NO_STORE),
      del(ADMIN_NO_STORE),
    ),
    handler: handleNaverCafe,
  },
  {
    id: "naver-cafe.posts",
    owner: "naver-cafe",
    path: apiRoutes.naverCafe.posts.pattern,
    methods: methods(
      get({
        auth: "member-policy",
        cache: "visibility-dependent",
        successStatus: 200,
      }),
      del(ADMIN_NO_STORE),
    ),
    handler: handleNaverCafe,
  },
  {
    id: "operations.status",
    owner: "operations",
    path: apiRoutes.operations.status.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOperations,
  },
  {
    id: "operations.d1-observability",
    owner: "operations",
    path: apiRoutes.operations.d1Observability.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOperations,
  },
  {
    id: "operations.job-summaries",
    owner: "operations",
    path: apiRoutes.operations.jobSummaries.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOperations,
  },
  {
    id: "operations.runs",
    owner: "operations",
    path: apiRoutes.operations.runs.pattern,
    methods: methods(
      get(ADMIN_NO_STORE),
      post({ ...ADMIN_NO_STORE, successStatus: 202 }),
    ),
    handler: handleOperations,
  },
  {
    id: "operations.run",
    owner: "operations",
    path: apiRoutes.operations.run.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOperations,
  },
  {
    id: "operations.run-retry",
    owner: "operations",
    path: apiRoutes.operations.retryRun.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })),
    handler: handleOperations,
  },
  {
    id: "operations.naver-cafe-check",
    owner: "naver-cafe",
    path: apiRoutes.naverCafe.checkNow.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })),
    handler: handleOperations,
  },
  {
    id: "operations.retention-status",
    owner: "operations",
    path: apiRoutes.operations.retentionStatus.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleOperations,
  },
  {
    id: "operations.retention-prune",
    owner: "operations",
    path: apiRoutes.operations.retentionPrune.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })),
    handler: handleOperations,
  },
  {
    id: "operations.live-schedule-auto-fill",
    owner: "operations",
    path: apiRoutes.operations.liveScheduleAutoFill.pattern,
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handleLiveScheduleAutoFill,
  },
  {
    id: "settings.root",
    owner: "configuration",
    path: apiRoutes.configuration.settings.pattern,
    methods: methods(get(ADMIN_NO_STORE), put(ADMIN_NO_STORE)),
    handler: handleAdminSettings,
  },
  {
    id: "settings.audit-logs",
    owner: "audit",
    path: apiRoutes.audit.adminLogs.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleAdminAuditLogs,
  },
  {
    id: "settings.logs",
    owner: "schedules",
    path: apiRoutes.schedules.updateLogs.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handleUpdateLogs,
  },
  {
    id: "settings.log-delete",
    owner: "schedules",
    path: apiRoutes.schedules.updateLog.pattern,
    numericParams: ["id"],
    methods: methods(del(ADMIN_NO_STORE)),
    handler: handleUpdateLogs,
  },
  {
    id: "settings.run-now",
    owner: "schedules",
    path: apiRoutes.schedules.runNow.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })),
    handler: handleManualAutoUpdate,
  },
  {
    id: "settings.x-collection-run",
    owner: "x-posts",
    path: apiRoutes.xPosts.runCollectionNow.pattern,
    methods: methods(post({ ...ADMIN_NO_STORE, successStatus: 202 })),
    handler: handleManualXCollection,
  },
  {
    id: "settings.pending-list",
    owner: "schedules",
    path: apiRoutes.schedules.pending.list.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handlePendingScheduleQuery,
  },
  {
    id: "settings.pending-rejections",
    owner: "schedules",
    path: apiRoutes.schedules.pending.rejections.pattern,
    methods: methods(get(ADMIN_NO_STORE)),
    handler: handlePendingScheduleQuery,
  },
  {
    id: "settings.pending-rejection-reopen",
    owner: "schedules",
    path: apiRoutes.schedules.pending.reopenRejection.pattern,
    numericParams: ["id"],
    methods: methods(post(ADMIN_NO_STORE)),
    handler: handlePendingScheduleCommand,
  },
  ...[
    {
      action: "reset-processed",
      path: apiRoutes.schedules.pending.resetProcessed.pattern,
    },
    {
      action: "apply-empty-target",
      path: apiRoutes.schedules.pending.applyEmptyTarget.pattern,
    },
    {
      action: "approve",
      path: apiRoutes.schedules.pending.approve.pattern,
    },
    {
      action: "reject",
      path: apiRoutes.schedules.pending.reject.pattern,
    },
  ].map(
    ({ action, path }): WorkerRouteDefinition => ({
      id: `settings.pending-${action}`,
      owner: "schedules",
      path,
      numericParams: ["id"],
      methods: methods(post(ADMIN_NO_STORE)),
      handler: handlePendingScheduleCommand,
    }),
  ),
  ...[
    {
      action: "actions",
      path: apiRoutes.schedules.pending.actions.pattern,
    },
    {
      action: "approve-selected",
      path: apiRoutes.schedules.pending.approveSelected.pattern,
    },
    {
      action: "reject-selected",
      path: apiRoutes.schedules.pending.rejectSelected.pattern,
    },
    {
      action: "approve-all",
      path: apiRoutes.schedules.pending.approveAll.pattern,
    },
    {
      action: "reject-all",
      path: apiRoutes.schedules.pending.rejectAll.pattern,
    },
  ].map(
    ({ action, path }): WorkerRouteDefinition => ({
      id: `settings.pending-${action}`,
      owner: "schedules",
      path,
      methods: methods(post(ADMIN_NO_STORE)),
      handler: handlePendingScheduleCommand,
    }),
  ),
];

export const workerRouteRegistry = createRouteRegistry(routeDefinitions);
export const workerRouteManifest = workerRouteRegistry.manifest;
import { isOtwPlayAiExecutionAvailable } from "../platform/otw-play-ai-policy";
