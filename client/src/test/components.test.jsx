import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { StatusBadge, EmptyState, Button, Toggle } from '../components/ui';
import DataTable from '../components/ui/DataTable';

describe('UI components', () => {
  it('renders a readable status badge', () => {
    render(<StatusBadge status="PENDING_APPROVAL" />);
    expect(screen.getByText('Pending Approval')).toBeInTheDocument();
  });
  it('renders an empty state with an action', () => {
    render(<EmptyState title="No members" body="Add one" action={<Button>Add</Button>} />);
    expect(screen.getByText('No members')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add' })).toBeInTheDocument();
  });
  it('toggles a switch', () => {
    const onChange = vi.fn();
    render(<Toggle checked={false} onChange={onChange} label="Auto-renew" />);
    fireEvent.click(screen.getByRole('switch'));
    expect(onChange).toHaveBeenCalledWith(true);
  });
  it('sorts and paginates table rows client-side', () => {
    const rows = Array.from({ length: 15 }, (_, i) => ({ id: i, name: `Member ${String(i).padStart(2, '0')}` }));
    render(<DataTable rows={rows} pageSize={10} columns={[{ key: 'name', header: 'Name', sortable: true }]} />);
    expect(screen.getAllByText(/Member 0[0-9]/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Page 1 of 2/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    fireEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(screen.getAllByText('Member 14').length).toBeGreaterThan(0);
  });
});
