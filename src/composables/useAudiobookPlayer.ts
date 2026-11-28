import { computed, onBeforeUnmount, ref } from 'vue';
import type { AudiobookManifest, SentenceCue } from 'src/models/learning';
import { LearningApi } from 'src/services/learning-api';

const POLL_INTERVAL_MS = 1200;

export function useAudiobookPlayer() {
  const audio = new Audio();
  const wordAudio = new Audio();
  const manifest = ref<AudiobookManifest | null>(null);
  const currentSegmentIndex = ref(0);
  const activeCue = ref<SentenceCue | null>(null);
  const isPlaying = ref(false);
  const isPreparing = ref(false);
  const error = ref('');
  const progress = ref(0);
  const chapterEnded = ref(false);
  const hasLoadedAudio = ref(false);
  const readySegments = computed(
    () => manifest.value?.segments.filter((segment) => segment.status === 'ready').length ?? 0,
  );
  const totalSegments = computed(() => manifest.value?.segments.length ?? 0);
  let pollTimer: ReturnType<typeof setTimeout> | undefined;
  let requestToken = 0;
  let resumeAfterWord = false;
  let stopAtMs: number | null = null;

  const currentSegment = computed(
    () => manifest.value?.segments[currentSegmentIndex.value] ?? null,
  );

  const updateCue = () => {
    const segment = currentSegment.value;
    const currentMs = audio.currentTime * 1000;
    activeCue.value =
      segment?.cues.find((cue) => currentMs >= cue.startMs && currentMs < cue.endMs) ?? null;
    progress.value = audio.duration > 0 ? audio.currentTime / audio.duration : 0;
    if (stopAtMs !== null && currentMs >= stopAtMs) {
      stopAtMs = null;
      audio.pause();
    }
  };

  const loadSegment = async (
    index: number,
    cue?: SentenceCue,
    stopAtCueEnd = false,
  ): Promise<void> => {
    const segment = manifest.value?.segments[index];
    if (!segment?.audioUrl || segment.status !== 'ready') throw new Error('该片段仍在准备中');
    error.value = '';
    currentSegmentIndex.value = index;
    audio.src = segment.audioUrl;
    audio.load();
    hasLoadedAudio.value = true;
    stopAtMs = cue && stopAtCueEnd ? cue.endMs : null;
    if (cue) audio.currentTime = cue.startMs / 1000;
    await audio.play();
  };

  const refreshUntilPlayable = async (
    chapterId: string,
    voiceId: string,
    speed: number,
    token: number,
  ) => {
    clearTimeout(pollTimer);
    const refreshed = await LearningApi.getAudiobook(chapterId, voiceId, speed);
    if (token !== requestToken) return;
    manifest.value = refreshed;
    const playableIndex = manifest.value.segments.findIndex(
      (segment) => segment.status === 'ready',
    );
    if (playableIndex >= 0) {
      isPreparing.value = false;
      await loadSegment(playableIndex);
      return;
    }
    if (manifest.value.status === 'failed') throw new Error('听书生成失败，请重试');
    pollTimer = setTimeout(
      () => void refreshUntilPlayable(chapterId, voiceId, speed, token).catch(handleError),
      POLL_INTERVAL_MS,
    );
  };

  const refreshUntilComplete = async (
    chapterId: string,
    voiceId: string,
    speed: number,
    token: number,
  ): Promise<void> => {
    clearTimeout(pollTimer);
    const refreshed = await LearningApi.getAudiobook(chapterId, voiceId, speed);
    if (token !== requestToken) return;
    manifest.value = refreshed;
    if (manifest.value.status === 'ready') {
      isPreparing.value = false;
      return;
    }
    if (manifest.value.status === 'failed') throw new Error('听书生成失败，请重试');
    pollTimer = setTimeout(
      () => void refreshUntilComplete(chapterId, voiceId, speed, token).catch(handleError),
      POLL_INTERVAL_MS,
    );
  };

  const loadExistingManifest = async (
    chapterId: string,
    voiceId: string,
    speed: number,
  ): Promise<boolean> => {
    const token = ++requestToken;
    clearTimeout(pollTimer);
    isPreparing.value = false;
    error.value = '';
    try {
      const existing = await LearningApi.getAudiobook(chapterId, voiceId, speed);
      if (token !== requestToken) return false;
      manifest.value = existing;
      const hasReadySegment = existing.segments.some((segment) => segment.status === 'ready');
      if (existing.status !== 'ready' && existing.status !== 'failed') {
        isPreparing.value = !hasReadySegment;
        void refreshUntilComplete(chapterId, voiceId, speed, token).catch(handleError);
      }
      return true;
    } catch {
      // 没有生成过音频时 manifest 接口会返回 404，这是正常的空状态，不提示错误。
      if (token === requestToken) {
        manifest.value = null;
        isPreparing.value = false;
      }
      return false;
    }
  };

  const refreshUntilReady = async (
    chapterId: string,
    voiceId: string,
    speed: number,
    segmentIndex: number,
    token = requestToken,
  ): Promise<void> => {
    if (token !== requestToken) return;
    const segment = manifest.value?.segments[segmentIndex];
    if (segment?.status === 'ready' && segment.audioUrl) return;
    isPreparing.value = true;
    const refreshed = await LearningApi.getAudiobook(chapterId, voiceId, speed);
    if (token !== requestToken) return;
    manifest.value = refreshed;
    const refreshedSegment = manifest.value.segments[segmentIndex];
    if (refreshedSegment?.status === 'ready' && refreshedSegment.audioUrl) {
      isPreparing.value = false;
      return;
    }
    if (manifest.value.status === 'failed') throw new Error('听书生成失败，请重试');
    await new Promise<void>((resolve, reject) => {
      pollTimer = setTimeout(() => {
        void refreshUntilReady(chapterId, voiceId, speed, segmentIndex, token)
          .then(resolve)
          .catch(reject);
      }, POLL_INTERVAL_MS);
    });
    isPreparing.value = false;
  };

  const handleError = (cause: unknown) => {
    error.value = cause instanceof Error ? cause.message : '听书播放失败';
    isPreparing.value = false;
    isPlaying.value = false;
  };

  const prepareAndPlay = async (
    bookId: string,
    chapterId: string,
    voiceId: string,
    speed: number,
  ) => {
    const token = ++requestToken;
    try {
      chapterEnded.value = false;
      error.value = '';
      isPreparing.value = true;
      const prepared = await LearningApi.prepareAudiobook(bookId, chapterId, voiceId, speed);
      if (token !== requestToken) return;
      manifest.value = prepared;
      const ready = manifest.value.segments.findIndex((segment) => segment.status === 'ready');
      if (ready >= 0) {
        isPreparing.value = false;
        await loadSegment(ready);
      } else {
        await refreshUntilPlayable(chapterId, voiceId, speed, token);
      }
    } catch (cause) {
      handleError(cause);
    }
  };

  const generateAudiobook = async (
    bookId: string,
    chapterId: string,
    voiceId: string,
    speed: number,
  ): Promise<void> => {
    const token = ++requestToken;
    clearTimeout(pollTimer);
    try {
      chapterEnded.value = false;
      error.value = '';
      isPreparing.value = true;
      const prepared = await LearningApi.prepareAudiobook(bookId, chapterId, voiceId, speed);
      if (token !== requestToken) return;
      manifest.value = prepared;
      if (prepared.status === 'ready') {
        isPreparing.value = false;
        return;
      }
      await refreshUntilComplete(chapterId, voiceId, speed, token);
    } catch (cause) {
      handleError(cause);
    }
  };

  const toggle = () => {
    if (audio.paused) void audio.play().catch(handleError);
    else audio.pause();
  };

  const allCues = (): Array<{ segmentIndex: number; cue: SentenceCue }> =>
    (manifest.value?.segments ?? []).flatMap((segment, segmentIndex) =>
      segment.cues.map((cue) => ({ segmentIndex, cue })),
    );

  const loadCue = async (
    target: { segmentIndex: number; cue: SentenceCue },
    stopAtCueEnd = false,
  ) => {
    const current = manifest.value;
    if (!current) throw new Error('请先点击播放生成听书');
    const token = requestToken;
    await refreshUntilReady(
      current.chapterId,
      current.voiceId,
      current.speed,
      target.segmentIndex,
      token,
    );
    if (token !== requestToken) return;
    await loadSegment(target.segmentIndex, target.cue, stopAtCueEnd);
  };

  const moveCue = async (offset: number) => {
    const cues = allCues();
    const index = Math.max(
      0,
      cues.findIndex((item) => item.cue.id === activeCue.value?.id),
    );
    const target = cues[index + offset];
    if (target) await loadCue(target).catch(handleError);
  };

  const playCue = async (cue: SentenceCue) => {
    const segmentIndex = manifest.value?.segments.findIndex((segment) =>
      segment.cues.some((item) => item.id === cue.id),
    );
    if (segmentIndex !== undefined && segmentIndex >= 0) {
      try {
        await loadCue({ segmentIndex, cue }, true);
      } catch (cause) {
        handleError(cause);
      } finally {
        isPreparing.value = false;
      }
    }
  };

  const playWordAudio = (url: string) => {
    resumeAfterWord ||= !audio.paused;
    audio.pause();
    wordAudio.pause();
    wordAudio.src = url;
    wordAudio.load();
    void wordAudio.play().catch(handleError);
  };

  const setPlaybackRate = (rate: number) => {
    audio.playbackRate = rate;
  };

  wordAudio.addEventListener('ended', () => {
    if (resumeAfterWord) void audio.play().catch(handleError);
    resumeAfterWord = false;
  });

  audio.addEventListener('timeupdate', updateCue);
  audio.addEventListener('play', () => (isPlaying.value = true));
  audio.addEventListener('pause', () => (isPlaying.value = false));
  audio.addEventListener('ended', () => {
    const next = currentSegmentIndex.value + 1;
    if (next < (manifest.value?.segments.length ?? 0)) void loadSegment(next).catch(handleError);
    else {
      isPlaying.value = false;
      chapterEnded.value = true;
    }
  });

  const stop = () => {
    requestToken += 1;
    clearTimeout(pollTimer);
    audio.pause();
    audio.removeAttribute('src');
    wordAudio.pause();
    wordAudio.removeAttribute('src');
    wordAudio.load();
    resumeAfterWord = false;
    stopAtMs = null;
    audio.load();
    manifest.value = null;
    activeCue.value = null;
    progress.value = 0;
    hasLoadedAudio.value = false;
    isPreparing.value = false;
    isPlaying.value = false;
    error.value = '';
    chapterEnded.value = false;
  };

  onBeforeUnmount(stop);
  return {
    manifest,
    activeCue,
    isPlaying,
    isPreparing,
    error,
    progress,
    chapterEnded,
    hasLoadedAudio,
    readySegments,
    totalSegments,
    loadExistingManifest,
    prepareAndPlay,
    generateAudiobook,
    toggle,
    previousCue: () => moveCue(-1),
    nextCue: () => moveCue(1),
    playCue,
    playWordAudio,
    setPlaybackRate,
    stop,
  };
}
