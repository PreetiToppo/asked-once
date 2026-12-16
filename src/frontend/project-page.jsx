import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Box, Stack, Inline, Heading, Text, Button, Lozenge, SectionMessage, Spinner, DynamicTable, Link, Textfield, Toggle, Label,
  BarChart, Code, Modal, ModalBody, ModalFooter, ModalHeader, ModalTitle, ModalTransition, xcss
} from '@forge/react';
import { call, card } from './shared.jsx';

/** Preview, then publish, the Decisions section for one spec page. */
function PublishDecisions({ spec, onClose }) {
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call('previewDecisions', { pageId: spec.id }).then(setPreview).catch((e) => setError(e.message));
  }, [spec.id]);

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      setResult(await call('publishDecisions', { pageId: spec.id }));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const ex = preview?.excluded;
  const skipped = ex ? ex.notVisible + ex.restricted + ex.unverified + ex.needsReconfirmation : 0;
  return (
    <Modal onClose={onClose} width="x-large">
      <ModalHeader>
        <ModalTitle>{`Add decisions to '${spec.title}'`}</ModalTitle>
      </ModalHeader>
      <ModalBody>
        <Stack space="space.150">
          {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
          {!preview && !error ? <Spinner label="Collecting decisions" /> : null}
          {preview && !result ? (
            <Stack space="space.150">
              <Text>
                {preview.page.hasSection
                  ? 'The "Decisions" section on this page will be refreshed with the list below. The rest of the page is not changed.'
                  : 'A "Decisions" section with the list below will be added at the end of this page. The rest of the page is not changed.'}
              </Text>
              <DynamicTable
                head={{ cells: [{ key: 'id', content: 'Id' }, { key: 'q', content: 'Question' }, { key: 'd', content: 'Decision' }, { key: 'by', content: 'Decided by' }, { key: 'w', content: 'Work item' }] }}
                rows={preview.rows.map((r) => ({
                  key: r.id,
                  cells: [
                    { key: 'id', content: <Code>{r.id}</Code> },
                    { key: 'q', content: r.question },
                    { key: 'd', content: r.kind === 'assumption' ? `Assumption (reviewed): ${r.decision}` : r.decision },
                    { key: 'by', content: r.decidedBy },
                    { key: 'w', content: r.issueKey }
                  ]
                }))}
                emptyView={<Text>No verified decisions for this page yet.</Text>}
              />
              {skipped ? (
                <SectionMessage appearance="information" title={`${skipped} not included`}>
                  {ex.unverified ? <Text>{`${ex.unverified} unverified answer(s): confirm them in Jira first.`}</Text> : null}
                  {ex.needsReconfirmation ? <Text>{`${ex.needsReconfirmation} answer(s) need re-confirmation after the spec changed.`}</Text> : null}
                  {ex.restricted ? <Text>{`${ex.restricted} from work items with issue security: page readers may not be allowed to see them.`}</Text> : null}
                  {ex.notVisible ? <Text>{`${ex.notVisible} from work items you can't open.`}</Text> : null}
                </SectionMessage>
              ) : null}
              <Text size="small" color="color.text.subtle">
                Everyone who can read this page will see these decisions. The new page version is saved under your name.
              </Text>
            </Stack>
          ) : null}
          {result ? (
            <SectionMessage appearance="success" title={`Published ${result.published} decision${result.published > 1 ? 's' : ''} (page version ${result.version})`}>
              <Text>
                Readers of the spec now see what was decided, so the next person or agent doesn't need to ask.{' '}
                {result.url ? <Link href={result.url} openNewTab>Open the page</Link> : null}
              </Text>
            </SectionMessage>
          ) : null}
        </Stack>
      </ModalBody>
      <ModalFooter>
        <Button appearance="subtle" onClick={onClose}>{result ? 'Close' : 'Cancel'}</Button>
        {!result ? (
          <Button appearance="primary" isDisabled={busy || !preview?.rows?.length} onClick={publish}>
            {busy ? 'Publishing…' : 'Publish to Confluence'}
          </Button>
        ) : null}
      </ModalFooter>
    </Modal>
  );
}

const tile = xcss({ padding: 'space.200', borderColor: 'color.border', borderWidth: 'border.width', borderStyle: 'solid', borderRadius: 'border.radius', minWidth: '150px' });

function Metric({ label, value, hint = null }) {
  return (
    <Box xcss={tile}>
      <Stack space="space.050">
        <Text size="small" color="color.text.subtle">{label}</Text>
        <Heading size="large">{value === null || value === undefined ? '–' : String(value)}</Heading>
        {hint ? <Text size="small" color="color.text.subtlest">{hint}</Text> : null}
      </Stack>
    </Box>
  );
}

function Settings({ initial, onSaved, setError }) {
  const [s, setS] = useState(initial);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const saved = await call('saveSettings', { settings: s });
      setS(saved);
      onSaved(saved);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Box xcss={card}>
      <Stack space="space.150">
        <Heading size="small">Settings (project admins)</Heading>
        <Inline space="space.200" shouldWrap>
          <Stack space="space.050">
            <Label labelFor="escalate">Pass to the next person after (hours)</Label>
            <Textfield id="escalate" type="number" value={String(s.escalateAfterHours)} onChange={(e) => setS({ ...s, escalateAfterHours: e.target.value })} />
          </Stack>
          <Stack space="space.050">
            <Label labelFor="within">Apply the agent's default after (hours)</Label>
            <Textfield id="within" type="number" value={String(s.answerWithinHours)} onChange={(e) => setS({ ...s, answerWithinHours: e.target.value })} />
          </Stack>
        </Inline>
        <Inline space="space.100" alignBlock="center">
          <Toggle id="reuse" isChecked={s.autoReuse} onChange={() => setS({ ...s, autoReuse: !s.autoReuse })} />
          <Label labelFor="reuse">Answer from memory when a strong prior answer exists</Label>
        </Inline>
        <Button appearance="primary" isDisabled={busy} onClick={save}>Save settings</Button>
      </Stack>
    </Box>
  );
}

const DEMO_STEPS = ['setup', 'memory', 'assumption', 'open'];
const DEMO_STEP_LABELS = {
  setup: 'Creating a spec page and three work items…',
  memory: 'Asking the first question and answering it, so the team has a remembered answer…',
  assumption: 'Turning an unanswered question into an assumption…',
  open: 'Asking a question that waits on you…'
};

const issueLink = (key) => (key ? <Link href={`/browse/${key}`}>{key}</Link> : null);

function DemoData({ initial, onLoaded, setError }) {
  const [demo, setDemo] = useState(initial);
  const [spaceKey, setSpaceKey] = useState('');
  const [running, setRunning] = useState(null);
  const unfinished = demo && !demo.done;

  const run = async () => {
    setError(null);
    const steps = unfinished ? DEMO_STEPS.filter((s) => s !== 'setup') : DEMO_STEPS;
    try {
      for (const step of steps) {
        setRunning(step);
        setDemo(await call('runDemoStep', { step, spaceKey }));
      }
      onLoaded();
    } catch (e) {
      setError(`Demo data: ${e.message}`);
    } finally {
      setRunning(null);
    }
  };

  const i = demo?.issues || {};
  const q = demo?.questions || {};
  return (
    <Box xcss={card}>
      <Stack space="space.150">
        <Heading size="small">Demo data (project admins)</Heading>
        <Text>
          Try every part of Asked Once in a few minutes. This creates a spec page in Confluence and three work items in this
          project, then adds a remembered answer, an unreviewed assumption and a question that waits on you. Nothing outside
          this project and that page is changed.
        </Text>
        {!demo?.done ? (
          <Stack space="space.050">
            <Label labelFor="demo-space">Confluence space key (optional)</Label>
            <Textfield id="demo-space" placeholder="Leave empty to use the first space you can write to" value={spaceKey} onChange={(e) => setSpaceKey(e.target.value)} />
          </Stack>
        ) : null}
        {running ? (
          <Inline space="space.100" alignBlock="center">
            <Spinner size="small" label="Loading demo data" />
            <Text>{DEMO_STEP_LABELS[running]}</Text>
          </Inline>
        ) : null}
        {(demo?.notes || []).map((n, idx) => (
          <SectionMessage key={`n${idx}`} appearance="warning"><Text>{n}</Text></SectionMessage>
        ))}
        {demo?.done ? (
          <SectionMessage appearance="success" title="Demo data is ready. Things to try:">
            <Stack space="space.075">
              <Text>1. Open {issueLink(i.api)}. A question from the demo coding agent is waiting on you, with the reasons you were picked. While it's open, it blocks Done if the Asked Once validator is on the Done transition. Answer it in the panel.</Text>
              <Text>2. On {issueLink(i.api)}, ask "For JPY partial refunds, do we round each line half up or always round down?". {issueLink(i.console)} already answered it ({q.memory?.id}), so it's answered from memory and nobody is asked.</Text>
              <Text>3. Open {issueLink(i.email)}. Nobody answered {q.assumption?.id}, so the default became a ⚠ assumption. Find it with the JQL askedOnceUnreviewed &gt; 0, then click "Assumption is OK, mark reviewed".</Text>
              {demo.page ? (
                <Text>4. Edit <Link href={demo.page.url} openNewTab>the spec page</Link> (change "30 days" to "14 days") and publish. About a minute later, the earlier answers show "Needs re-confirmation".</Text>
              ) : null}
              {demo.page ? <Text>5. Back on this page, click "Add decisions to page" under "Specs that cause the most questions".</Text> : null}
            </Stack>
          </SectionMessage>
        ) : null}
        <Inline space="space.100">
          <Button appearance={demo?.done ? 'default' : 'primary'} isDisabled={!!running} onClick={run}>
            {unfinished ? 'Finish loading demo data' : demo?.done ? 'Load another demo set' : 'Load demo data'}
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
}

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [publishing, setPublishing] = useState(null);
  const load = async () => {
    try {
      setData(await call('getProjectView', {}));
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);

  if (!data && !error) return <Spinner label="Loading" />;
  if (!data) return <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage>;
  const { stats, recent } = data;
  const kindData = Object.entries(stats.kinds).map(([kind, count]) => ({ kind, count }));
  const demoCard = data.canConfigure ? <DemoData initial={data.demo} onLoaded={load} setError={setError} /> : null;
  // On an empty project the demo card comes first, so someone trying the app finds it straight away.
  const demoFirst = !!demoCard && stats.totals.asked === 0;

  return (
    <Stack space="space.300">
      <Stack space="space.100">
        <Heading size="large">Asked Once · {data.projectKey}</Heading>
        <Text color="color.text.subtle">Where AI agents get stuck in this project, who unblocks them, and how many interruptions the team's answer memory saved.</Text>
      </Stack>
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      {demoFirst ? demoCard : null}
      <Inline space="space.200" shouldWrap>
        <Metric label="Questions asked" value={stats.totals.asked} />
        <Metric label="Waiting now" value={stats.totals.open} />
        <Metric label="Interruptions avoided" value={stats.totals.interruptionsAvoided} hint="answered from memory" />
        <Metric label="Median time to answer" value={stats.totals.medianMinutesToAnswer === null ? null : `${stats.totals.medianMinutesToAnswer}m`} />
        <Metric label="Assumptions to review" value={stats.totals.assumed} />
      </Inline>

      <Inline space="space.300" shouldWrap alignBlock="start">
        <Box xcss={xcss({ minWidth: '320px' })}>
          <Stack space="space.100">
            <Heading size="small">Specs that cause the most questions</Heading>
            <Text size="small" color="color.text.subtle">Fixing these pages unblocks agents and people at the same time. Publish the answers into the page so nobody has to ask again.</Text>
            <DynamicTable
              head={{ cells: [{ key: 'page', content: 'Linked page' }, { key: 'n', content: 'Questions' }, { key: 'a', content: '' }] }}
              rows={stats.specsCausingQuestions.map((p, i) => ({
                key: `p${i}`,
                cells: [
                  { key: 'page', content: p.url ? <Link href={p.url} openNewTab>{p.title}</Link> : p.title },
                  { key: 'n', content: String(p.count) },
                  { key: 'a', content: p.id ? <Button onClick={() => setPublishing(p)}>Add decisions to page</Button> : '' }
                ]
              }))}
              emptyView={<Text>No linked pages yet.</Text>}
            />
          </Stack>
        </Box>
        <Box xcss={xcss({ minWidth: '320px' })}>
          <Stack space="space.100">
            <Heading size="small">Work items where agents got stuck</Heading>
            <DynamicTable
              head={{ cells: [{ key: 'issue', content: 'Work item' }, { key: 'n', content: 'Questions' }] }}
              rows={stats.hotspots.map((h, i) => ({
                key: `h${i}`,
                cells: [
                  { key: 'issue', content: <Link href={`/browse/${h.issueKey}`}>{`${h.issueKey} ${h.summary || ''}`}</Link> },
                  { key: 'n', content: String(h.count) }
                ]
              }))}
              emptyView={<Text>No questions yet.</Text>}
            />
          </Stack>
        </Box>
      </Inline>

      <Inline space="space.300" shouldWrap alignBlock="start">
        <Box xcss={xcss({ minWidth: '320px' })}>
          <Stack space="space.100">
            <Heading size="small">Who unblocks the agents</Heading>
            <DynamicTable
              head={{ cells: [{ key: 'who', content: 'Person' }, { key: 'n', content: 'Answers' }] }}
              rows={stats.answerers.map((a, i) => ({ key: `a${i}`, cells: [{ key: 'who', content: a.name }, { key: 'n', content: String(a.answered) }] }))}
              emptyView={<Text>No answers yet.</Text>}
            />
          </Stack>
        </Box>
        {kindData.length ? (
          <Box xcss={xcss({ minWidth: '320px' })}>
            <BarChart data={kindData} xAccessor="kind" yAccessor="count" title="Questions by kind" />
          </Box>
        ) : null}
      </Inline>

      <Stack space="space.100">
        <Heading size="small">Recent questions</Heading>
        <DynamicTable
          head={{ cells: [{ key: 'id', content: 'Id' }, { key: 'issue', content: 'Work item' }, { key: 'q', content: 'Question' }, { key: 's', content: 'Status' }] }}
          rows={recent.map((r) => ({
            key: r.id,
            cells: [
              { key: 'id', content: <Code>{r.id}</Code> },
              { key: 'issue', content: <Link href={`/browse/${r.issueKey}`}>{r.issueKey}</Link> },
              { key: 'q', content: r.question },
              { key: 's', content: <Lozenge appearance={r.status === 'answered' ? 'success' : r.status === 'open' ? 'moved' : r.status === 'assumed' ? 'removed' : 'default'}>{r.reused ? `${r.status} · reused ${r.reused}×` : r.status}</Lozenge> }
            ]
          }))}
          emptyView={<Text>No questions yet.</Text>}
        />
      </Stack>

      {!demoFirst ? demoCard : null}
      {data.canConfigure ? (
        <Settings initial={data.settings} onSaved={(settings) => setData({ ...data, settings })} setError={setError} />
      ) : null}
      <Button appearance="subtle" onClick={load}>Refresh</Button>
      <ModalTransition>
        {publishing ? <PublishDecisions spec={publishing} onClose={() => setPublishing(null)} /> : null}
      </ModalTransition>
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
