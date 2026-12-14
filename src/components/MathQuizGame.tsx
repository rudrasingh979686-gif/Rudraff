import React, { useCallback, useEffect, useState } from 'react';
import { HelpCircle, CheckCircle2, XCircle, RefreshCw, Play, ShieldCheck, Clock } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type {
  AdCampaign,
  QuizQuestionResponse,
  QuizSubmitResponse,
  UserProfile,
} from '../types';

interface MathQuizGameProps {
  token: string;
  user: UserProfile;
  campaigns: AdCampaign[];
  cooldownLeft: number;
  onTriggerRewardedAd: (campaignId: string) => void;
}

export function MathQuizGame({
  token,
  user,
  campaigns,
  cooldownLeft,
  onTriggerRewardedAd,
}: MathQuizGameProps) {
  const [question, setQuestion] = useState<QuizQuestionResponse | null>(null);
  const [loadingQuestion, setLoadingQuestion] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [result, setResult] = useState<QuizSubmitResponse | null>(null);
  const [error, setError] = useState('');

  const loadNextQuestion = useCallback(async () => {
    setError('');
    setResult(null);
    setSelectedOption(null);
    setLoadingQuestion(true);
    try {
      const q = await apiRequest<QuizQuestionResponse>(
        '/api/quiz/next',
        { method: 'POST' },
        token
      );
      setQuestion(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load quiz question.');
    } finally {
      setLoadingQuestion(false);
    }
  }, [token]);

  useEffect(() => {
    loadNextQuestion();
  }, [loadNextQuestion]);

  const handleSelectOption = async (optionValue: number) => {
    if (!question || submitting || result) return;
    setError('');
    setSelectedOption(optionValue);
    setSubmitting(true);
    try {
      const res = await apiRequest<QuizSubmitResponse>(
        '/api/quiz/submit',
        {
          method: 'POST',
          body: JSON.stringify({
            questionId: question.questionId,
            selectedOption: optionValue,
          }),
        },
        token
      );
      setResult(res);

      // Correct answer -> automatically launch an eligible rewarded ad!
      // Wrong answer -> no ad appears.
      if (res.correct && res.canTriggerAd && campaigns.length > 0) {
        const pickedCampaign = campaigns[Math.floor(Math.random() * campaigns.length)];
        window.setTimeout(() => {
          onTriggerRewardedAd(pickedCampaign.id);
        }, 700);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to verify answer.');
    } finally {
      setSubmitting(false);
    }
  };

  const accuracy =
    question && question.stats.totalAttempts > 0
      ? Math.round((question.stats.correctCount / question.stats.totalAttempts) * 100)
      : 0;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Quiz KPI Strip */}
      <section className="grid grid-cols-3 gap-4">
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-400">Correct Answers</p>
          <p className="text-xl sm:text-2xl font-bold text-[#18F268] font-mono-tabular mt-1">
            {result ? result.stats.correctCount : question?.stats.correctCount ?? 0}
          </p>
        </div>
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-400">Accuracy</p>
          <p className="text-xl sm:text-2xl font-bold text-[#F5B82E] font-mono-tabular mt-1">
            {accuracy}%
          </p>
        </div>
        <div className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-4 sm:p-5">
          <p className="text-xs text-slate-400">Daily Ads Left</p>
          <p className="text-xl sm:text-2xl font-bold text-white font-mono-tabular mt-1">
            {Math.max(0, user.dailyAdLimit - user.adsWatchedToday)} / {user.dailyAdLimit}
          </p>
        </div>
      </section>

      {/* Main Quiz Arena Card */}
      <section className="bg-[#0E1218] border border-white/[0.08] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#18F268]">
              Math Quiz Arena · Correct Answer Launches Ad · Wrong Answer = No Ad
            </p>
            <h1 className="text-2xl font-bold text-white mt-1 flex items-center gap-2">
              <HelpCircle className="w-6 h-6 text-[#F5B82E]" />
              <span>Solve &amp; Unlock Rewarded Ad</span>
            </h1>
          </div>
          <button
            type="button"
            onClick={loadNextQuestion}
            disabled={loadingQuestion}
            className="px-4 h-10 rounded-xl bg-[#161C24] hover:bg-[#1E2632] border border-white/[0.09] text-xs font-semibold text-white flex items-center gap-1.5 transition-colors self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingQuestion ? 'animate-spin' : ''}`} />
            <span>New Question</span>
          </button>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {error}
          </div>
        )}

        {/* Question Prompt Display */}
        <div className="bg-[#07090C] border border-white/[0.08] rounded-2xl py-8 px-6 text-center space-y-2">
          <p className="text-xs text-slate-400">Choose the correct answer below</p>
          <p className="text-4xl sm:text-5xl font-bold text-white font-mono-tabular tracking-tight">
            {loadingQuestion || !question ? '...' : question.prompt}
          </p>
        </div>

        {/* 2x2 Option Grid */}
        {question && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {question.options.map((opt) => {
              const isSelected = selectedOption === opt;
              const isCorrectOption = result && opt === result.expectedAnswer;
              const isWrongSelected = result && isSelected && !result.correct;

              let btnStyle =
                'bg-[#131820] hover:bg-[#19202B] border-white/[0.1] text-white';
              if (result) {
                if (isCorrectOption) {
                  btnStyle = 'bg-[#18F268]/15 border-[#18F268] text-[#18F268]';
                } else if (isWrongSelected) {
                  btnStyle = 'bg-red-500/15 border-red-500 text-red-300';
                } else {
                  btnStyle = 'bg-[#0B0E14] border-white/[0.06] text-slate-500';
                }
              }

              return (
                <button
                  key={opt}
                  type="button"
                  disabled={Boolean(result) || submitting || loadingQuestion}
                  onClick={() => handleSelectOption(opt)}
                  className={`min-h-[60px] rounded-xl border text-xl font-bold font-mono-tabular transition-colors cursor-pointer disabled:cursor-default ${btnStyle}`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        )}

        {/* Answer Verification Feedback */}
        {result && (
          <div
            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              result.correct
                ? 'bg-[#18F268]/10 border-[#18F268]/30'
                : 'bg-red-500/10 border-red-500/30'
            }`}
          >
            <div className="flex items-start gap-3">
              {result.correct ? (
                <CheckCircle2 className="w-5 h-5 text-[#18F268] shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              )}
              <div>
                <p
                  className={`text-sm font-bold ${
                    result.correct ? 'text-[#18F268]' : 'text-red-300'
                  }`}
                >
                  {result.correct
                    ? result.canTriggerAd
                      ? 'Right Answer! Opening Rewarded Ad...'
                      : 'Right Answer!'
                    : 'Wrong Answer — No Ad Shown'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5">{result.message}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {result.correct && !result.dailyLimitReached && cooldownLeft > 0 && (
                <span className="text-xs font-mono-tabular text-[#F5B82E] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Wait {cooldownLeft}s</span>
                </span>
              )}
              {result.correct && !result.canTriggerAd && !result.dailyLimitReached && cooldownLeft === 0 && campaigns[0] && (
                <button
                  type="button"
                  onClick={() => onTriggerRewardedAd(campaigns[0].id)}
                  className="px-4 h-10 rounded-xl bg-[#18F268] text-[#050806] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Watch Ad Now</span>
                </button>
              )}
              <button
                type="button"
                onClick={loadNextQuestion}
                className="px-4 h-10 rounded-xl bg-[#161C24] hover:bg-[#1E2632] border border-white/[0.1] text-white font-semibold text-xs cursor-pointer"
              >
                Next Question
              </button>
            </div>
          </div>
        )}

        <div className="pt-4 border-t border-white/[0.07] flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-[#18F268] shrink-0" />
          <span>
            Answers are checked on the server. Coins are awarded only after completing the
            rewarded video ad (50% net revenue split).
          </span>
        </div>
      </section>
    </div>
  );
}
