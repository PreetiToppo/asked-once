import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Stack, Inline, Text, Heading, Button, Lozenge, TextArea, Textfield, SectionMessage, Spinner, Code, Toggle, Label
} from '@forge/react';
import { call, when, card, OpenQuestion } from './shared.jsx';

function AssumedQuestion({ q, onChanged, setError }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('answer', { id: q.id, text: draft });
      setDraft('');
      await onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const review = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('reviewAssumption', { id: q.id });
      await onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const reviewed = !!q.assumption.reviewedAt;
  return (
    <SectionMessage
      appearance={reviewed ? 'information' : 'warning'}
      title={reviewed ? `Assumption ${q.id}: reviewed by ${q.assumption.reviewedBy?.displayName || 'a reviewer'}` : `Assumption ${q.id}: review before merging`}
    >
      <Stack space="space.100">
        <Text>{q.assumption.text}</Text>
        {q.assumption.text !== q.question ? <Text size="small" color="color.text.subtle">Question was: {q.question}</Text> : null}
        <TextArea placeholder="Correct it with a real answer…" value={draft} onChange={(e) => setDraft(e.target.value)} minimumRows={1} />
        <Inline space="space.100" shouldWrap>
          <Button isDisabled={busy || !draft.trim()} onClick={submit}>Replace assumption with answer</Button>
          {!reviewed ? <Button appearance="primary" isDisabled={busy} onClick={review}>Assumption is OK, mark reviewed</Button> : null}
        </Inline>
      </Stack>
    </SectionMessage>
  );
}

function StaleAnswer({ q, onChanged, setError }) {
  const [busy, setBusy] = useState(false);
  const reconfirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('reconfirm', { id: q.id });
      await onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <SectionMessage appearance="discovery" title={`Needs re-confirmation: '${q.answer.stale.pageTitle}' changed ${when(q.answer.stale.at)}`}>
      <Stack space="space.100">
        <Text size="small" color="color.text.subtle">{`${q.id} · ${q.question}`}</Text>
        <Text weight="medium">{q.answer.option ? `${q.answer.option}: ${q.answer.text}` : q.answer.text}</Text>
        <Text size="small">{`Answered by ${q.answer.by.displayName} ${when(q.answer.at)}. Agents won't reuse it until it's re-confirmed.`}</Text>
        <Button appearance="primary" isDisabled={busy} onClick={reconfirm}>Still correct</Button>
      </Stack>
    </SectionMessage>
  );
}

function AnsweredQuestion({ q, onChanged, setError }) {
  const toggle = async () => {
    setError(null);
    try {
      await call('promote', { id: q.id, promoted: !q.promoted });
      await onChanged();
    } catch (e) {
      setError(e.message);
    }
  };
  return (
    <Box xcss={card}>
      <Stack space="space.075">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Lozenge appearance="success">answered</Lozenge>
          <Code>{q.id}</Code>
          {q.reuse?.count ? <Lozenge appearance="discovery">{`reused ${q.reuse.count}×`}</Lozenge> : null}
          {q.answer.verified === false && !q.promoted ? (
            <Lozenge appearance="moved">unverified · not reused automatically</Lozenge>
          ) : null}
          <Text size="small" color="color.text.subtle">by {q.answer.by.displayName} · {when(q.answer.at)}</Text>
        </Inline>
        <Text size="small" color="color.text.subtle">{q.question}</Text>
        <Text weight="medium">{q.answer.option ? `${q.answer.option}: ${q.answer.text}` : q.answer.text}</Text>
        <Inline space="space.100" alignBlock="center">
          <Toggle id={`promote-${q.id}`} isChecked={!!q.promoted} onChange={toggle} />
          <Label labelFor={`promote-${q.id}`}>Team answer (reuse across the whole project)</Label>
        </Inline>
      </Stack>
    </Box>
  );
}

function AskForm({ onAsked, setError }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState('');
  const [blocking, setBlocking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const submit = async () => {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await call('ask', { question, options, blocking });
      if (r.status === 'error') throw new Error(r.message);
      setResult(r);
      setQuestion('');
      setOptions('');
      await onAsked();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack space="space.100">
      <Heading size="xsmall">Ask the person who knows</Heading>
      <TextArea placeholder="One specific question about this work item" value={question} onChange={(e) => setQuestion(e.target.value)} minimumRows={2} />
      <Textfield placeholder="Options (optional), separated by |" value={options} onChange={(e) => setOptions(e.target.value)} />
      <Inline space="space.100" alignBlock="center">
        <Toggle id="ask-blocking" isChecked={blocking} onChange={() => setBlocking(!blocking)} />
        <Label labelFor="ask-blocking">Must be answered before Done</Label>
      </Inline>
      <Inline space="space.100" alignBlock="center">
        <Button appearance="primary" isDisabled={busy || question.trim().length < 10} onClick={submit}>Find who knows and ask</Button>
        {busy ? <Spinner size="small" /> : null}
      </Inline>
      {result?.status === 'answered_from_memory' ? (
        <SectionMessage appearance="success" title={`Already answered (${result.questionId})`}>
          <Text>{result.answer}</Text>
          <Text size="small">Answered by {result.answeredBy} on {result.originalIssue}. Nobody was interrupted.</Text>
        </SectionMessage>
      ) : null}
      {result?.status === 'asked' ? (
        <SectionMessage appearance="information" title={`Asked ${result.routedTo.name} (${result.questionId})`}>
          <Text>Why: {result.routedTo.why.join('; ')}</Text>
          {result.fallbacks?.length ? <Text size="small">If unanswered, next: {result.fallbacks.join(', ')}</Text> : null}
        </SectionMessage>
      ) : null}
      {result?.status === 'asked_unrouted' ? (
        <SectionMessage appearance="warning" title={`Posted ${result.questionId}, but nobody was identified`}>
          <Text>Add a reporter, component lead or a linked spec page owned by someone else, or pass it on in the question card.</Text>
          {(result.evidenceChecked || []).map((line, i) => (
            <Text key={i} size="small">{`• ${line}`}</Text>
          ))}
        </SectionMessage>
      ) : null}
    </Stack>
  );
}

function App() {
  const [view, setView] = useState(null);
  const [error, setError] = useState(null);
  const [showAnswered, setShowAnswered] = useState(false);

  const load = async () => {
    try {
      setView(await call('getIssueView', {}));
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);

  if (!view && !error) return <Spinner label="Loading questions" />;
  const qs = view?.questions || [];
  const open = qs.filter((q) => q.status === 'open');
  const assumed = qs.filter((q) => q.status === 'assumed');
  const answered = qs.filter((q) => q.status === 'answered' && !q.answer?.stale);
  const stale = qs.filter((q) => q.status === 'answered' && q.answer?.stale);
  const unreviewed = assumed.filter((q) => !q.assumption?.reviewedAt);

  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={open.length ? 'moved' : 'default'}>{`${open.length} waiting`}</Lozenge>
        <Lozenge appearance={unreviewed.length ? 'removed' : 'default'}>{`${unreviewed.length} to review`}</Lozenge>
        <Lozenge appearance="success">{`${answered.length} answered`}</Lozenge>
        {stale.length ? <Lozenge appearance="discovery">{`${stale.length} to re-confirm`}</Lozenge> : null}
        <Button appearance="subtle" onClick={load}>Refresh</Button>
      </Inline>
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      {!qs.length ? (
        <Text color="color.text.subtle">
          No questions yet. When an AI agent working on this item needs a decision, it asks here, and the right person gets one notification.
        </Text>
      ) : null}
      {open.map((q) => <OpenQuestion key={q.id} q={q} onChanged={load} setError={setError} />)}
      {unreviewed.length || open.some((q) => q.blocking !== false) ? (
        <Text size="small" color="color.text.subtle">
          While questions are waiting or assumptions are unreviewed, the Asked Once workflow gate (if your admin enabled it) keeps this item from moving to Done.
        </Text>
      ) : null}
      {assumed.map((q) => <AssumedQuestion key={q.id} q={q} onChanged={load} setError={setError} />)}
      {stale.map((q) => <StaleAnswer key={q.id} q={q} onChanged={load} setError={setError} />)}
      {answered.length ? (
        <Stack space="space.100">
          <Button appearance="subtle" onClick={() => setShowAnswered(!showAnswered)}>
            {showAnswered ? 'Hide answered' : `Show ${answered.length} answered`}
          </Button>
          {showAnswered ? answered.map((q) => <AnsweredQuestion key={q.id} q={q} onChanged={load} setError={setError} />) : null}
        </Stack>
      ) : null}
      <AskForm onAsked={load} setError={setError} />
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
