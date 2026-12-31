import { BadRequestException, NotFoundException } from '@nestjs/common';
import { OutputSignupInviteDto } from './dto/output-signup-invite.dto';
import { SignupInvitesService } from './signup-invites.service';

const DAY_MS = 24 * 60 * 60 * 1000;

describe('SignupInvitesService', () => {
  const query = jest.fn();
  const service = new SignupInvitesService({ query } as never, {
    generate: () => 'invite-id',
  });
  const row = {
    id: 'invite-id',
    description: 'Cantina da Ana',
    expires_at: new Date(Date.now() + DAY_MS),
    used_at: null,
    created_at: new Date(),
  };

  beforeEach(() => query.mockReset());

  it('returns the token once and stores only its hash, for 7 days', async () => {
    query.mockResolvedValue([row]);

    const invite = await service.create('Cantina da Ana', 'auditor-id');

    const [, params] = query.mock.calls[0];
    expect(invite.token).toMatch(/^[0-9a-f]{64}$/);
    expect(params).not.toContain(invite.token);
    expect(params[1]).toMatch(/^[0-9a-f]{64}$/);
    expect(params[4].getTime() - Date.now()).toBeCloseTo(7 * DAY_MS, -4);
  });

  it('checks the hash of the token', async () => {
    query.mockResolvedValueOnce([row]);
    const { token } = await service.create('Ana', 'auditor-id');
    query.mockResolvedValueOnce([{ id: 'invite-id' }]);

    await service.check(token);

    expect(query.mock.calls[1][1][0]).toBe(query.mock.calls[0][1][1]);
  });

  it('refuses an unknown, used or expired invite', async () => {
    query.mockResolvedValue([]);
    const client = { query: jest.fn().mockResolvedValue({ rows: [] }) };

    await expect(service.check('x')).rejects.toThrow(BadRequestException);
    await expect(service.lock(client as never, 'x')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('does not remove an unknown or used invite', async () => {
    query.mockResolvedValue([]);

    await expect(service.remove('id')).rejects.toThrow(NotFoundException);
  });

  it.each([
    ['pending', {}],
    ['expired', { expires_at: new Date(Date.now() - 1) }],
    ['used', { used_at: new Date(), expires_at: new Date(0) }],
  ])('lists the status %s without the hash', (status, changes) => {
    const output = OutputSignupInviteDto.fromTable({
      ...row,
      ...changes,
      token_hash: 'hash',
    } as never);

    expect(output.status).toBe(status);
    expect(JSON.stringify(output)).not.toContain('hash');
  });
});
