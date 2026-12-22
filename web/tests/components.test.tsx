import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Button } from '../src/components/Button';
import { SegmentedControl } from '../src/components/SegmentedControl';
import { MetricCard } from '../src/components/MetricCard';
import { EmptyState, ErrorState, Skeleton, ComingSoon } from '../src/components/States';
import { ChartCard } from '../src/components/ChartCard';
import { EvalTable } from '../src/components/EvalTable';
import { Card } from '../src/components/Card';
import { ToastProvider, useToast } from '../src/components/Toast';
import { NavBar } from '../src/components/NavBar';
import { Home } from '../src/pages/Home';
import { AblationChart, TrainingCharts } from '../src/pages/Lab';
import { headline, parseResults } from '../src/lib/results';

const sample = parseResults(JSON.parse(readFileSync(resolve(__dirname, 'fixtures/results.sample.json'), 'utf8')));
const placeholder = JSON.parse(readFileSync(resolve(__dirname, '../public/data/results.json'), 'utf8'));

class RO { observe() {} disconnect() {} unobserve() {} }
beforeEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).ResizeObserver = RO;
});

describe('primitives render', () => {
  it('Button, Card, states', () => {
    render(<><Button loading>Save</Button><Card>c</Card><Skeleton /><EmptyState title="Empty" /><ErrorState title="Oops" onRetry={() => {}} /></>);
    expect(screen.getByRole('button', { name: /save/i })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('Oops');
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
  it('SegmentedControl is a keyboard radiogroup', () => {
    const on = vi.fn();
    render(<SegmentedControl name="t" label="Pick" value="a" onChange={on} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />);
    const a = screen.getByRole('radio', { name: 'A' });
    expect(a).toHaveAttribute('aria-checked', 'true');
    fireEvent.keyDown(a, { key: 'ArrowRight' });
    expect(on).toHaveBeenCalledWith('b');
  });
  it('MetricCard shows the source label', () => {
    render(<MetricCard value="61%" label="Win rate" source="results.json" />);
    expect(screen.getByText('Source: results.json')).toBeInTheDocument();
  });
  it('ChartCard toggles to a data table', () => {
    render(<ChartCard title="T" caption="C" table={{ columns: ['x', 'y'], rows: [[1, 2]] }}><div>chart</div></ChartCard>);
    fireEvent.click(screen.getByRole('button', { name: /view data as table/i }));
    expect(screen.getByRole('table')).toBeInTheDocument();
  });
  it('Toast shows messages', () => {
    function Fire() {
      const t = useToast();
      return <button onClick={() => t('Explanations are resting')}>go</button>;
    }
    render(<ToastProvider><Fire /></ToastProvider>);
    fireEvent.click(screen.getByText('go'));
    expect(screen.getByRole('status')).toHaveTextContent('Explanations are resting');
  });
  it('NavBar has links', () => {
    render(<MemoryRouter><NavBar /></MemoryRouter>);
    expect(screen.getAllByRole('link', { name: 'Lab' }).length).toBeGreaterThan(0);
  });
});

describe('results-driven UI', () => {
  it('placeholder results show "coming soon", never numbers', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(placeholder))) as unknown as typeof fetch;
    render(<MemoryRouter><Home /></MemoryRouter>);
    await waitFor(() => expect(screen.getByText('Training results coming soon')).toBeInTheDocument());
    expect(screen.queryByText(/Source: results.json/)).toBeNull();
  });
  it('real results render values taken from results.json', () => {
    render(<ComingSoon />);
    const h = headline(sample);
    expect(h.totalShots).toBe(sample.training.total_shots);
    render(<EvalTable rows={sample.panel} />);
    const firstWin = `${(sample.panel[0].win * 100).toFixed(1)}%`;
    expect(screen.getAllByText(firstWin).length).toBeGreaterThan(0);
  });
  it('Lab charts offer tables built from results.json', () => {
    render(<><TrainingCharts r={sample} /><AblationChart r={sample} /></>);
    const toggles = screen.getAllByRole('button', { name: /view data as table/i });
    expect(toggles.length).toBeGreaterThanOrEqual(3);
    fireEvent.click(toggles[toggles.length - 1]);
    expect(screen.getByText('Full method (same budget)')).toBeInTheDocument();
  });
});
