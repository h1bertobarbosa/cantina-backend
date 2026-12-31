import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { LogsController } from 'src/logs/logs.controller';
import { UsersController } from 'src/users/users.controller';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const query = jest.fn();
  const guard = new RolesGuard(new Reflector(), { query } as never);
  const activate = (
    controller: { prototype: object },
    method: string,
    id?: string,
  ) =>
    guard.canActivate({
      getHandler: () => controller.prototype[method],
      getClass: () => controller,
      switchToHttp: () => ({
        getRequest: () => ({
          params: { id },
          user: { sub: 'user-id', accountId: 'account-id' },
        }),
      }),
    } as unknown as ExecutionContext);

  beforeEach(() => query.mockReset());

  const management = [
    'create',
    'update',
    'updatePassword',
    'updateStatus',
    'remove',
  ];

  it.each(management)('users.%s requires an administrator', async (method) => {
    query.mockResolvedValue([{ role: 'operator' }]);
    await expect(
      activate(UsersController, method, 'other-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    for (const role of ['admin', 'auditor']) {
      query.mockResolvedValue([{ role }]);
      await expect(activate(UsersController, method, 'other-id')).resolves.toBe(
        true,
      );
    }
  });

  it.each(['findAccounts', 'findAll'])(
    'logs.%s requires an auditor',
    async (method) => {
      query.mockResolvedValue([{ role: 'admin' }]);
      await expect(activate(LogsController, method)).rejects.toBeInstanceOf(
        ForbiddenException,
      );

      query.mockResolvedValue([{ role: 'auditor' }]);
      await expect(activate(LogsController, method)).resolves.toBe(true);
    },
  );

  it('lets users change only their own password', async () => {
    query.mockResolvedValue([{ role: 'operator' }]);

    await expect(
      activate(UsersController, 'updatePassword', 'user-id'),
    ).resolves.toBe(true);
    await expect(
      activate(UsersController, 'update', 'user-id'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies a deleted user whose token is still valid', async () => {
    query.mockResolvedValue([]);
    await expect(activate(UsersController, 'create')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('ignores routes without a rule', async () => {
    await expect(activate(UsersController, 'findAll')).resolves.toBe(true);
    expect(query).not.toHaveBeenCalled();
  });
});
