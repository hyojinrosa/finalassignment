import { useCallback, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { LoadingScreen } from './components/common/LoadingScreen';
import { SejongChatbot } from './components/chat/SejongChatbot';
import { HomeMenuScreen } from './components/home/HomeMenuScreen';
import { NameOnboardingModal } from './components/home/NameOnboardingModal';
import { MainLayout } from './components/layout/MainLayout';
import { SettingsModal } from './components/settings/SettingsModal';
import { LearningTab } from './components/tabs/LearningTab';
import { PracticeTab } from './components/tabs/PracticeTab';
import { RhythmGameTab } from './components/tabs/RhythmGameTab';
import { ScoreCreatorTab } from './components/tabs/ScoreCreatorTab';
import { SongPracticeTab } from './components/tabs/SongPracticeTab';
import { VirtualInstrumentTab } from './components/tabs/VirtualInstrumentTab';
import type { DansoScore } from './constants/dansoScores';
import type { HandSizeOption } from './constants/handSize';
import { useAudioPitch } from './hooks/useAudioPitch';
import {
  clearUserProgress,
  getPrimaryBadge,
  loadUserProgress,
  recordLearningStoryComplete,
  recordRhythmGameResult,
  recordSongPracticed,
  saveHandSizePreference,
  savePlaybackOrderMode,
  saveUserName,
  type UserProgressData,
} from './utils/userProgressStorage';
import type { PlaybackOrderMode } from './utils/playbackSequence';

export function App() {
  const location = useLocation();
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [progress, setProgress] = useState<UserProgressData>(() =>
    loadUserProgress(),
  );
  const [isEditingName, setIsEditingName] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isEntering, setIsEntering] = useState(true);
  const [pendingCustomScore, setPendingCustomScore] =
    useState<DansoScore | null>(null);

  const audioPitch = useAudioPitch();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setIsEntering(false);
    }, 550);
    return () => window.clearTimeout(timer);
  }, []);

  const showOnboarding = !progress.userName || isEditingName;
  const primaryBadge = getPrimaryBadge(progress);

  useEffect(() => {
    if (location.pathname !== '/practice') {
      setIsCameraActive(false);
    }
  }, [location.pathname]);

  const handleCameraActiveChange = useCallback((active: boolean) => {
    setIsCameraActive(active);
  }, []);

  const handleSubmitName = useCallback((name: string) => {
    setProgress((prev) => saveUserName(prev, name));
    setIsEditingName(false);
  }, []);

  const handleHandSizeChange = useCallback((handSize: HandSizeOption) => {
    setProgress((prev) => saveHandSizePreference(prev, handSize));
  }, []);

  const handlePlaybackOrderModeChange = useCallback(
    (mode: PlaybackOrderMode) => {
      setProgress((prev) => savePlaybackOrderMode(prev, mode));
    },
    [],
  );

  const handleSongComplete = useCallback((songTitle: string) => {
    setProgress((prev) => recordSongPracticed(prev, songTitle));
  }, []);

  const handleStoryComplete = useCallback(
    (storyTitle: string, stickerLabel: string, xpReward: number) => {
      setProgress((prev) =>
        recordLearningStoryComplete(prev, storyTitle, stickerLabel, xpReward),
      );
    },
    [],
  );

  const handleGameComplete = useCallback(
    (jangdanName: string, score: number) => {
      setProgress((prev) =>
        recordRhythmGameResult(prev, jangdanName, score),
      );
    },
    [],
  );

  const handleResetProgress = useCallback(() => {
    const empty = clearUserProgress();
    setProgress(empty);
    setIsEditingName(false);
  }, []);

  if (isEntering) {
    return <LoadingScreen message="국악 마을로 가는 중..." />;
  }

  return (
    <>
      <MainLayout
        userName={progress.userName}
        primaryBadge={primaryBadge}
        isCameraActive={isCameraActive}
        audioPitch={audioPitch}
        onOpenSettings={() => setIsSettingsOpen(true)}
      >
        <Routes>
          <Route
            path="/"
            element={
              <HomeMenuScreen
                progress={progress}
                onEditName={() => setIsEditingName(true)}
              />
            }
          />
          <Route
            path="/learning"
            element={
              <LearningTab
                earnedStickers={progress.earnedStickers}
                learningXp={progress.learningXp}
                onStoryComplete={handleStoryComplete}
              />
            }
          />
          <Route
            path="/practice"
            element={
              <PracticeTab
                audioPitch={audioPitch}
                onCameraActiveChange={handleCameraActiveChange}
                onSongComplete={handleSongComplete}
              />
            }
          />
          <Route
            path="/virtual"
            element={
              <VirtualInstrumentTab
                studentId={progress.userName}
                handSize={progress.handSize}
                playbackOrderMode={progress.playbackOrderMode}
                onPlaybackOrderModeChange={handlePlaybackOrderModeChange}
                onHandSizeChange={handleHandSizeChange}
                onSongComplete={handleSongComplete}
              />
            }
          />
          <Route
            path="/song-practice"
            element={
              <SongPracticeTab
                audioPitch={audioPitch}
                studentId={progress.userName}
                handSize={progress.handSize}
                playbackOrderMode={progress.playbackOrderMode}
                initialCustomScore={pendingCustomScore}
                onConsumeCustomScore={() => setPendingCustomScore(null)}
                onPlaybackOrderModeChange={handlePlaybackOrderModeChange}
                onHandSizeChange={handleHandSizeChange}
                onSongComplete={handleSongComplete}
              />
            }
          />
          <Route
            path="/score-creator"
            element={
              <ScoreCreatorTab
                onLaunchScorePractice={(score) => setPendingCustomScore(score)}
              />
            }
          />
          <Route
            path="/rhythm"
            element={<RhythmGameTab onGameComplete={handleGameComplete} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </MainLayout>

      {/* 라우터 바깥 최상위 글로벌 플로팅 챗봇 (모든 화면 우측 하단 고정) */}
      <SejongChatbot />

      <SettingsModal
        isOpen={isSettingsOpen}
        progress={progress}
        onEditName={() => setIsEditingName(true)}
        onPlaybackOrderModeChange={handlePlaybackOrderModeChange}
        onResetProgress={handleResetProgress}
        onClose={() => setIsSettingsOpen(false)}
      />

      <NameOnboardingModal
        key={isEditingName ? 'edit' : `init-${progress.userName}`}
        isOpen={showOnboarding}
        initialName={progress.userName}
        onSubmitName={handleSubmitName}
        onCancel={
          progress.userName ? () => setIsEditingName(false) : undefined
        }
      />
    </>
  );
}

export default App;
