import React, { useState } from 'react';
import {
  Box, Stack, Inline, Text, Button, ButtonGroup, Lozenge, TextArea, UserPicker, User, SectionMessage, Spinner, Code, Link, xcss
} from '@forge/react';
import { invoke } from '@forge/bridge';
export const LETTERS = 'ABCDEF';
export const card = xcss({
  padding: 'space.150',
  borderColor: 'color.border',
  borderWidth: 'border.width',
  borderStyle: 'solid',
  borderRadius: 'border.radius'
});

export const KIND_APPEARANCE = {
  requirement: 'new', technical: 'inprogress', priority: 'moved', design: 'discovery', access: 'removed', policy: 'removed'
};

export function when(iso) {
  if (!iso) return '';
  const diff = new Date(iso).getTime() - Date.now();
  const h = Math.round(Math.abs(diff) / 3600000);
  if (h < 1) return diff > 0 ? 'within the hour' : 'just now';
  const span = h < 48 ? `${h}h` : `${Math.round(h / 24)}d`;
  return diff > 0 ? `in ${span}` : `${span} ago`;
}

export async function call(name, payload) {
  /** @type {any} */
  const res = await invoke(name, payload);
  if (!res?.ok) throw new Error(res?.error || 'Request failed');
  return res.data;
}

export function OpenQuestion({ q, onChanged, setError, showIssue = false }) {
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await onChanged();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const answer = (payload) => run(() => call('answer', { id: q.id, ...payload }));
  const hasNext = q.routing.index + 1 < q.routing.chain.length;

  return (
    <Box xcss={card}>
      <Stack space="space.100">
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Lozenge appearance={KIND_APPEARANCE[q.kind] || 'default'}>{q.kind}</Lozenge>
          <Code>{q.id}</Code>
          {showIssue ? (
            <Link href={`/browse/${q.issueKey}`} openNewTab>{`${q.issueKey} ${q.issueSummary || ''}`}</Link>
          ) : null}
          <Text size="small" color="color.text.subtle">
            from {q.askedBy.name} · asked {when(q.createdAt)}
            {q.dueAt ? ` · ${q.recommendedDefault ? 'default applies' : 'due'} ${when(q.dueAt)}` : ''}
          </Text>
        </Inline>
        <Text weight="medium">{q.question}</Text>
        {q.alreadyChecked ? <Text size="small" color="color.text.subtle">Already checked: {q.alreadyChecked}</Text> : null}
        {q.current ? (
          <Stack space="space.050">
            <Inline space="space.100" alignBlock="center">
              <Text size="small">Waiting on</Text>
              <User accountId={q.current.accountId} />
              <Lozenge appearance={q.routing.confidence === 'high' ? 'success' : 'default'}>{q.routing.confidence} confidence</Lozenge>
            </Inline>
            <Text size="small" color="color.text.subtle">Why: {q.current.reasons.slice(0, 3).join('; ') || 'suggested by a teammate'}</Text>
          </Stack>
        ) : (
          <SectionMessage appearance="warning">
            <Text>Nobody could be identified from this work item's context. Anyone can answer, or pass it to a person below.</Text>
          </SectionMessage>
        )}
        {q.options.length ? (
          <Inline space="space.100" shouldWrap>
            {q.options.map((o, i) => (
              <Button key={i} isDisabled={busy} onClick={() => answer({ option: LETTERS[i], text: '' })}>
                {`${LETTERS[i]}) ${o}`}
              </Button>
            ))}
          </Inline>
        ) : null}
        {q.recommendedDefault ? <Text size="small">Agent's default if unanswered: <Text weight="bold">{q.recommendedDefault}</Text></Text> : null}
        {q.blocking !== false ? <Text size="small" color="color.text.subtle">Blocks moving this work item to Done until answered.</Text> : null}
        <TextArea
          placeholder={q.options.length ? 'Or write a different answer…' : 'Write your answer…'}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          minimumRows={2}
          isDisabled={busy}
        />
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Button appearance="primary" isDisabled={busy || !draft.trim()} onClick={() => answer({ text: draft })}>
            Answer
          </Button>
          <ButtonGroup>
            {hasNext ? (
              <Button isDisabled={busy} onClick={() => run(() => call('reroute', { id: q.id }))}>
                {`Ask ${q.routing.chain[q.routing.index + 1].displayName} instead`}
              </Button>
            ) : null}
            <Button appearance="subtle" isDisabled={busy} onClick={() => run(() => call('withdraw', { id: q.id }))}>
              Withdraw
            </Button>
          </ButtonGroup>
          {busy ? <Spinner size="small" /> : null}
        </Inline>
        <UserPicker
          label="Send to someone else"
          name={`reroute-${q.id}`}
          placeholder="Pick the person who knows"
          onChange={(u) => u?.id && run(() => call('reroute', { id: q.id, toAccountId: u.id }))}
        />
      </Stack>
    </Box>
  );
}

