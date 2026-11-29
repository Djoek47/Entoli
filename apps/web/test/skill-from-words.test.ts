import { describe, expect, it } from 'vitest';
import { validateSkill } from '@entoli/sdk/skill';
import { skillFromWords } from '@/lib/skill-from-words';

const names = (d: string) => skillFromWords('X', d)?.acts.map((a) => a.name) ?? [];

describe('a first skill from the description, without a model', () => {
  it('reads the features a person describes', () => {
    expect(names('Customers book an appointment with a barber, pick a time slot, reschedule or cancel. The barber sees the day and can block a time.'))
      .toEqual(['appointment.book', 'slot.pick', 'appointment.reschedule', 'appointment.cancel', 'day.see', 'time.block']);
    expect(names('Players start a level, pause, restart, and see the leaderboard.')).toEqual(['level.start', 'level.pause', 'level.restart', 'leaderboard.see']);
    expect(names('A sneaker shop: browse products by size and colour, add to cart, checkout with a coupon, track the order.')).toEqual(['product.browse', 'cart.add', 'coupon.checkout', 'order.track']);
    expect(names('A todo list with a done screen. I can add, complete and clear todos.')).toEqual(['todo.add', 'todo.complete', 'todo.clear']);
  });

  it('is careful: paying, booking and deleting ask first', () => {
    const s = skillFromWords('Shop', 'Add to cart, checkout with a coupon, delete a review.')!;
    const by = Object.fromEntries(s.acts.map((a) => [a.name, a]));
    expect(by['coupon.checkout']).toMatchObject({ radius: 'external', undo: false });
    expect(by['review.delete']).toMatchObject({ undo: false });
    expect(by['cart.add']).toMatchObject({ radius: 'self', undo: true });
    expect(validateSkill(s).ok).toBe(true);
  });

  it('gives up honestly when there is nothing to read', () => {
    expect(skillFromWords('X', 'Something nice for my mum.')).toBeNull();
  });
});
