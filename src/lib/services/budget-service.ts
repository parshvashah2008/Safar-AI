/**
 * SAFAR AI — Decimal-Safe Expense Ledger & Budget Guardian
 * Syncs with Supabase PostgreSQL when signed in + localStorage persistence.
 */

import { generateId } from '@/lib/utils';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { getActiveSession } from '@/lib/auth/session';
import type { Expense, ExpenseCategory } from '@/types';

const STORAGE_KEY_EXPENSES = 'safar_expenses_v1';

let memoryExpenses: Expense[] = [];

function initExpenses() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY_EXPENSES);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) memoryExpenses = parsed;
      }
    } catch (e) {
      console.warn('Could not load expenses:', e);
    }
  }
}

function persistExpenses() {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(STORAGE_KEY_EXPENSES, JSON.stringify(memoryExpenses));
    } catch (e) {
      console.warn('Could not save expenses:', e);
    }
  }
}

export async function getExpenses(tripId?: string): Promise<Expense[]> {
  initExpenses();

  const sb = getSupabaseBrowserClient();
  const session = getActiveSession();
  if (sb && session?.mode === 'supabase') {
    try {
      let query = sb
        .from('expenses')
        .select('*')
        .eq('user_id', session.id)
        .order('date', { ascending: false })
        .order('created_at', { ascending: false });

      if (tripId) {
        query = query.eq('trip_id', tripId);
      }

      const { data } = await query;
      if (Array.isArray(data)) {
        const cloudExpenses = data.map((row) => ({
          ...row,
          amount: Number(row.amount),
        })) as Expense[];

        if (!tripId) {
          memoryExpenses = cloudExpenses;
        } else {
          const others = memoryExpenses.filter((e) => e.trip_id !== tripId);
          memoryExpenses = [...cloudExpenses, ...others];
        }
        persistExpenses();
        return tripId ? cloudExpenses : memoryExpenses;
      }
    } catch {
      // Fallback to local
    }
  }

  if (!tripId) return memoryExpenses;
  return memoryExpenses.filter((e) => e.trip_id === tripId);
}

export async function addExpense(expense: Omit<Expense, 'id' | 'created_at'>): Promise<Expense> {
  initExpenses();
  const session = getActiveSession();
  const sb = getSupabaseBrowserClient();

  const cleanAmount = Math.round(Number(expense.amount) * 100) / 100;
  const newExp: Expense = {
    ...expense,
    user_id: session?.id || expense.user_id || 'usr_local',
    amount: cleanAmount,
    id: generateId(),
    created_at: new Date().toISOString(),
  };

  if (sb && session?.mode === 'supabase') {
    try {
      const { data, error } = await sb
        .from('expenses')
        .insert({
          id: newExp.id,
          trip_id: newExp.trip_id,
          user_id: session.id,
          title: newExp.title,
          amount: newExp.amount,
          currency: newExp.currency,
          category: newExp.category,
          date: newExp.date,
          paid_by: newExp.paid_by,
          notes: newExp.notes,
          receipt_url: newExp.receipt_url,
          is_refunded: newExp.is_refunded,
        })
        .select()
        .single();
      if (!error && data) {
        newExp.id = data.id;
        newExp.created_at = data.created_at;
      }
    } catch {
      // Fallback to local persistence
    }
  }

  memoryExpenses.unshift(newExp);
  persistExpenses();
  return newExp;
}

export function calculateTripFinancials(budget: number, expenses: Expense[]) {
  const totalCents = expenses.reduce((sum, e) => {
    if (e.is_refunded) return sum;
    return sum + Math.round(Number(e.amount) * 100);
  }, 0);

  const spent = totalCents / 100;
  const remaining = Math.max(0, Math.round((budget - spent) * 100) / 100);
  const utilization = budget > 0 ? Math.round((spent / budget) * 100) : 0;

  const categories: Record<ExpenseCategory, number> = {
    flights: 0,
    trains: 0,
    buses: 0,
    local_transport: 0,
    accommodation: 0,
    meals: 0,
    activities: 0,
    visa_documents: 0,
    insurance: 0,
    fees_taxes: 0,
    shopping: 0,
    emergency: 0,
    other: 0,
  };

  expenses.forEach((e) => {
    if (!e.is_refunded) {
      categories[e.category] = Math.round(((categories[e.category] || 0) + Number(e.amount)) * 100) / 100;
    }
  });

  return {
    spent,
    remaining,
    utilization,
    utilizationPercent: utilization,
    plannedBudget: budget,
    remainingBudget: remaining,
    isOverBudget: spent > budget,
    isNearBudget: spent >= budget * 0.85 && spent <= budget,
    categories,
    totalSpent: spent,
  };
}

export function checkBudgetWarning(
  proposedAmount: number,
  currentSpent: number,
  budget: number
): {
  willOverrun: boolean;
  message: string;
  severity: 'normal' | 'warning' | 'critical';
} {
  const newTotal = Math.round((currentSpent + proposedAmount) * 100) / 100;
  if (budget <= 0) return { willOverrun: false, message: 'No budget set.', severity: 'normal' };
  if (newTotal > budget) {
    const overrun = Math.round((newTotal - budget) * 100) / 100;
    return {
      willOverrun: true,
      message: `Adding this will exceed your total planned budget by ₹${overrun.toLocaleString('en-IN')}.`,
      severity: 'critical',
    };
  }
  if (newTotal / budget >= 0.85) {
    return {
      willOverrun: false,
      message: `Notice: This purchase will bring your budget usage to ${Math.round((newTotal / budget) * 100)}%.`,
      severity: 'warning',
    };
  }
  return { willOverrun: false, message: 'Within healthy budget limits.', severity: 'normal' };
}
