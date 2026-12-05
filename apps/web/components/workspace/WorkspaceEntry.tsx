'use client';

import { useEffect, useState } from 'react';
import { GitBranch } from 'lucide-react';
import {
  createInquiry,
  createQuestionNode,
  deleteInquiry,
  enrollInCourse,
  getInquiry,
  getMe,
  getStamina,
  listEnrollments,
  listInquiries,
} from '../../lib/api-client';
import { AuthNotConfiguredError } from '../../lib/auth';
import { consumeAuthRedirectError, getAccountIdentity, signOut } from '../../lib/account';
import { AccountModal, type AccountModalMode } from '../auth/AccountModal';
import { bootstrapSession } from '../../lib/workspace-bootstrap';
import type { LearningSource, QuestionNode, StaminaState } from '../../lib/workspace-types';
import type { CommunityPost, ConceptGraph, CourseKey, Inquiry } from '@tattva/contracts';
import { TopNavBar, type TopNavView } from '../navigation/TopNavBar';
import { ProfileView } from '../profile/ProfileView';
import { HomeDashboardView } from '../dashboard/HomeDashboardView';
import { CreateInquiryView } from '../inquiry/CreateInquiryView';
import { Workspace } from './Workspace';
import { CommunityView } from '../community/CommunityView';
import { WorkspacesView } from '../workspaces/WorkspacesView';
import { ExamsView } from '../exams/ExamsView';
import { courseKeyForTrack } from '../../lib/workspace-courses';
import { EngineeringVideosView } from '../masterclass/EngineeringVideosView';
import { VideoPlayerModal } from '../masterclass/VideoPlayerModal';
import { InquirySwitcherModal } from '../inquiry/InquirySwitcherModal';
import type { NptelLecture } from '../../data/nptelPlaylists';

type ViewMode = TopNavView;

export function WorkspaceEntry() {
  const [activeView, setActiveView] = useState<ViewMode>('home');
  // A quiz to open straight away when Exams is reached from the profile.
  const [practiseQuizId, setPractiseQuizId] = useState<string | null>(null);
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  const [enrolledCourseKeys, setEnrolledCourseKeys] = useState<CourseKey[]>([]);
  const [activeInquiryId, setActiveInquiryId] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{ id: string; isAnonymous: boolean; email: string | null }>({
    id: 'anonymous',
    isAnonymous: true,
    email: null,
  });
  const [accountModal, setAccountModal] = useState<{ mode: AccountModalMode; notice: string | null } | null>(null);

  const handleSignOut = async () => {
    try {
      await signOut();
      window.location.assign(window.location.origin);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not sign out.');
    }
  };

  const [stamina, setStamina] = useState<StaminaState>({
    balance: 0,
    recentTransactions: [],
    streakDays: 0,
    conqueredInquiryIds: [],
  });

  const [workspaceData, setWorkspaceData] = useState<{
    source: LearningSource;
    content: string;
    nodes: QuestionNode[];
    conceptGraph: ConceptGraph;
  } | null>(null);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmittingNew, setIsSubmittingNew] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorToastMessage, setErrorToastMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!errorMessage) {
      setErrorToastMessage(null);
      return;
    }
    const storageKey = `tattva_seen_error:${errorMessage}`;
    let alreadySeen = false;
    try {
      alreadySeen = sessionStorage.getItem(storageKey) === '1';
      sessionStorage.setItem(storageKey, '1');
    } catch {
      // ignore storage errors
    }
    if (alreadySeen) {
      setErrorToastMessage(null);
      return;
    }
    setErrorToastMessage(errorMessage);
    const timer = setTimeout(() => setErrorToastMessage(null), 6000);
    return () => clearTimeout(timer);
  }, [errorMessage]);

  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState<boolean>(false);
  const [activeVideo, setActiveVideo] = useState<NptelLecture | null>(null);
  const [createPrefill, setCreatePrefill] = useState<{ question?: string; sourceId?: string }>({});

  const handleConvertVideoToInquiry = (lecture: NptelLecture) => {
    setActiveVideo(null);
    // Pressing Inquire enrolls the learner in the lecture's course. A failure
    // must not block the inquiry itself.
    const courseKey = courseKeyForTrack(lecture.track);
    enrollInCourse(courseKey)
      .then(() => setEnrolledCourseKeys((keys) => (keys.includes(courseKey) ? keys : [...keys, courseKey])))
      .catch((e) => console.warn('Could not enroll in course', e));
    setCreatePrefill({
      question: lecture.suggestedInquiryQuestion,
      sourceId: lecture.learningSourceId,
    });
    setActiveView('create');
  };

  const handleForkCommunityPost = (post: CommunityPost) => {
    if (post.learningSourceId) {
      setCreatePrefill({
        question: post.highlights[0]
          ? `Explain the core mechanism behind: ${post.highlights[0]}`
          : `Analyze the key ideas in "${post.title}"`,
        sourceId: post.learningSourceId,
      });
      setActiveView('create');
    }
  };

  const loadInquiryWorkspace = async (inquiryId: string) => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const [detail, wallet] = await Promise.all([
        getInquiry(inquiryId),
        getStamina(),
      ]);

      const nodes = detail.data.nodes.map((n) => ({
        ...n,
        status: 'ready' as const,
      }));
      setWorkspaceData({
        source: {
          id: detail.data.learningSource.id,
          title: detail.data.learningSource.title,
          description: detail.data.learningSource.description,
          sourceType: detail.data.learningSource.sourceType,
          sourceReference: detail.data.learningSource.sourceReference,
          durationMinutes: detail.data.learningSource.durationMinutes,
          textStatus: detail.data.learningSource.textStatus,
        },
        content: detail.data.learningSource.content,
        nodes,
        conceptGraph: detail.data.conceptGraph,
      });
      setStamina(wallet.data);
      setActiveInquiryId(inquiryId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not load inquiry workspace.');
    } finally {
      setIsLoading(false);
    }
  };

  const refreshInquiriesList = async () => {
    try {
      const listRes = await listInquiries();
      setInquiries(listRes.data);
    } catch (e) {
      console.warn('Could not list inquiries', e);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const session = await bootstrapSession();
        if (!active) return;

        const redirectError = consumeAuthRedirectError();
        if (redirectError) {
          const alreadyLinked = redirectError.code === 'identity_already_exists';
          setAccountModal({
            mode: alreadyLinked ? 'signin' : 'save',
            notice: alreadyLinked
              ? 'That Google account already belongs to a Tattva account. Sign in to it instead. Progress from this anonymous session will not be merged.'
              : redirectError.message,
          });
        }
        const identity = await getAccountIdentity().catch(() => null);

        const [meRes, walletRes, listRes, enrollRes] = await Promise.all([
          getMe().catch(() => null),
          getStamina().catch(() => null),
          listInquiries().catch(() => null),
          listEnrollments().catch(() => null),
        ]);

        if (meRes?.data?.user) {
          setCurrentUser({
            ...meRes.data.user,
            email: identity?.email ?? null,
          });
        }
        if (walletRes?.data) {
          setStamina(walletRes.data);
        }
        if (listRes?.data) {
          setInquiries(listRes.data);
        }
        if (enrollRes?.data) {
          setEnrolledCourseKeys(enrollRes.data.map((e) => e.courseKey));
        }

        const searchParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
        const sharedInquiryId = searchParams?.get('inquiry');
        const sharedView = searchParams?.get('view') as TopNavView | null;

        if (sharedInquiryId) {
          await loadInquiryWorkspace(sharedInquiryId);
          setActiveView('workspace');
        } else if (sharedView) {
          setActiveView(sharedView);
          setIsLoading(false);
        } else if (session.inquiryId) {
          await loadInquiryWorkspace(session.inquiryId);
          setActiveView('workspace');
        } else {
          setActiveView('home');
          setIsLoading(false);
        }
      } catch (error) {
        if (!active) return;
        setErrorMessage(
          error instanceof AuthNotConfiguredError
            ? 'Configure Supabase in apps/web/.env.local and apps/api/.env.local, then restart the dev servers.'
            : error instanceof Error
            ? error.message
            : 'Could not load your workspace.',
        );
        setIsLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const handleSelectInquiry = async (inquiryId: string) => {
    setActiveView('workspace');
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/?inquiry=${inquiryId}`);
    }
    await loadInquiryWorkspace(inquiryId);
  };

  const handleDeleteInquiry = async (inquiryId: string) => {
    setErrorMessage(null);
    try {
      await deleteInquiry(inquiryId);
      const listRes = await listInquiries();
      setInquiries(listRes.data);

      if (activeInquiryId === inquiryId) {
        const nextInquiry = listRes.data[0];
        if (nextInquiry) {
          await loadInquiryWorkspace(nextInquiry.id);
        } else {
          setActiveInquiryId(null);
          setWorkspaceData(null);
          setActiveView('home');
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Could not delete inquiry.');
    }
  };

  const handleCreateInquiry = async ({
    question,
    learningSourceId,
    title,
    researchMode,
  }: {
    question: string;
    learningSourceId: string;
    title?: string;
    researchMode: boolean;
  }) => {
    setIsSubmittingNew(true);
    setErrorMessage(null);
    try {
      const inqRes = await createInquiry(learningSourceId, title);
      const newInquiryId = inqRes.data.id;

      await createQuestionNode(newInquiryId, {
        question,
        parentNodeId: null,
        selectedFollowUpId: null,
        researchMode,
      });

      await refreshInquiriesList();
      setActiveView('workspace');
      await loadInquiryWorkspace(newInquiryId);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to launch technical inquiry.');
    } finally {
      setIsSubmittingNew(false);
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-bg text-fg">
      <TopNavBar
        activeView={activeView}
        onChangeView={(view) => {
          setPractiseQuizId(null);
          setActiveView(view);
        }}
        staminaScore={stamina.balance}
        streakDays={stamina.streakDays}
        user={currentUser}
        onOpenAccount={(mode) => setAccountModal({ mode, notice: null })}
        onSignOut={handleSignOut}
        onStartNewInquiry={() => {
          setCreatePrefill({});
          setActiveView('create');
        }}
        inquiries={inquiries}
        activeInquiryId={activeInquiryId}
        onSelectInquiry={handleSelectInquiry}
        onOpenInquirySwitcher={() => setIsInquiryModalOpen(true)}
      />

      {accountModal && (
        <AccountModal
          key={accountModal.mode}
          initialMode={accountModal.mode}
          initialNotice={accountModal.notice}
          onClose={() => setAccountModal(null)}
        />
      )}

      <main className="flex-1 min-h-0 overflow-hidden relative">
        {errorToastMessage && (
          <div className="absolute bottom-4 right-4 z-50 max-w-sm rounded-[10px] border-l-[3px] border-trap bg-surface-2 px-4 py-2.5 text-xs text-fg shadow-xl">
            {errorToastMessage}
          </div>
        )}

        {isLoading ? (
          <div className="grid h-full place-items-center bg-bg px-6 text-center text-sm text-fg/70">
            <p>Loading knowledge workspace…</p>
          </div>
        ) : activeView === 'home' ? (
          <div className="h-full overflow-y-auto">
            <HomeDashboardView
              inquiries={inquiries}
              onSelectInquiry={handleSelectInquiry}
              onStartNewInquiry={() => {
                setCreatePrefill({});
                setActiveView('create');
              }}
              onDeleteInquiry={handleDeleteInquiry}
              conqueredInquiryIds={stamina.conqueredInquiryIds}
            />
          </div>
        ) : activeView === 'create' ? (
          <div className="h-full overflow-y-auto">
            <CreateInquiryView
              initialQuestion={createPrefill.question}
              initialSourceId={createPrefill.sourceId}
              onCreateInquiry={handleCreateInquiry}
              onCancel={() => setActiveView(activeInquiryId ? 'workspace' : 'home')}
              isSubmitting={isSubmittingNew}
            />
          </div>
        ) : activeView === 'workspaces' ? (
          <div className="h-full overflow-y-auto">
            <WorkspacesView
              enrolledCourseKeys={enrolledCourseKeys}
              inquiries={inquiries}
              onSelectInquiry={handleSelectInquiry}
              onAskAboutTopic={handleConvertVideoToInquiry}
              onOpenMasterclass={() => setActiveView('masterclass')}
            />
          </div>
        ) : activeView === 'masterclass' ? (
          <div className="h-full overflow-y-auto">
            <EngineeringVideosView
              onSelectVideo={(video) => setActiveVideo(video)}
              onConvertVideoToInquiry={handleConvertVideoToInquiry}
              enrolledCourseKeys={enrolledCourseKeys}
            />
          </div>
        ) : activeView === 'exams' ? (
          <div className="h-full overflow-y-auto">
            <ExamsView initialQuizId={practiseQuizId} />
          </div>
        ) : activeView === 'community' ? (
          <div className="h-full overflow-y-auto">
            <CommunityView onForkPostToInquiry={handleForkCommunityPost} />
          </div>
        ) : activeView === 'profile' ? (
          <div className="h-full overflow-y-auto">
            <ProfileView
              onPractise={(quizId) => {
                setPractiseQuizId(quizId);
                setActiveView('exams');
              }}
            />
          </div>
        ) : workspaceData && activeInquiryId ? (
          <Workspace
            source={workspaceData.source}
            sourceBody={workspaceData.content}
            initialNodes={workspaceData.nodes}
            initialConceptGraph={workspaceData.conceptGraph}
            initialStamina={stamina}
            onStaminaChange={setStamina}
            inquiryId={activeInquiryId}
            onDeleteInquiry={() => void handleDeleteInquiry(activeInquiryId)}
            inquiries={inquiries}
            onSelectInquiry={handleSelectInquiry}
            onOpenInquirySwitcher={() => setIsInquiryModalOpen(true)}
            onStartNewInquiry={() => {
              setCreatePrefill({});
              setActiveView('create');
            }}
          />
        ) : (
          <div className="grid h-full place-items-center bg-bg px-6 text-center">
            <div className="flex flex-col items-center gap-3">
              <GitBranch className="h-6 w-6 text-fg-faint" />
              <p className="text-[15px] font-medium text-fg">No active inquiry selected</p>
              <p className="max-w-xs text-sm text-fg-muted">
                Select an inquiry to enter its split-screen workspace, or start a new one from Masterclass.
              </p>
              <button
                type="button"
                onClick={() => {
                  setCreatePrefill({});
                  setActiveView('create');
                }}
                className="mt-1 rounded-[6px] bg-surface-2 px-4 py-2 text-xs font-medium text-fg hover:bg-surface-3 transition cursor-pointer"
              >
                Start a new inquiry
              </button>
            </div>
          </div>
        )}
      </main>

      <VideoPlayerModal
        video={activeVideo}
        onClose={() => setActiveVideo(null)}
        onConvertVideoToInquiry={handleConvertVideoToInquiry}
      />

      <InquirySwitcherModal
        isOpen={isInquiryModalOpen}
        onClose={() => setIsInquiryModalOpen(false)}
        inquiries={inquiries}
        activeInquiryId={activeInquiryId}
        onSelectInquiry={handleSelectInquiry}
        onStartNewInquiry={() => {
          setCreatePrefill({});
          setActiveView('create');
        }}
      />
    </div>
  );
}
