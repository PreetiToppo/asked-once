import React, { useEffect, useState } from 'react';
import ForgeReconciler, { Stack, Inline, Heading, Text, Button, Lozenge, SectionMessage, Spinner, EmptyState } from '@forge/react';
import { call, OpenQuestion } from './shared.jsx';

function App() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const load = async () => {
    try {
      setData(await call('getInbox', {}));
    } catch (e) {
      setError(e.message);
    }
  };
  useEffect(() => {
    load();
  }, []);

  if (!data && !error) return <Spinner label="Loading your questions" />;
  const open = data?.open || [];
  return (
    <Stack space="space.200">
      <Inline space="space.100" alignBlock="center" spread="space-between">
        <Heading size="medium">Waiting on you</Heading>
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={open.length ? 'moved' : 'success'}>{`${open.length} open`}</Lozenge>
          <Button appearance="subtle" onClick={load}>Refresh</Button>
        </Inline>
      </Inline>
      <Text color="color.text.subtle">
        Questions from AI agents and teammates that Asked Once routed to you, soonest deadline first. Each answer is saved, so nobody asks you the same thing twice.
      </Text>
      {error ? <SectionMessage appearance="error"><Text>{error}</Text></SectionMessage> : null}
      {!open.length && !error ? (
        <EmptyState header="Nothing is waiting on you" description="When an agent needs a decision only you can make, it will show up here and on the work item." />
      ) : null}
      {open.map((q) => <OpenQuestion key={q.id} q={q} onChanged={load} setError={setError} showIssue />)}
    </Stack>
  );
}

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
