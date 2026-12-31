import { createParamDecorator, ExecutionContext } from '@nestjs/common';
export interface UserSession {
  sub: string;
  /** Sessao de login (`user_sessions.id`). */
  sid: string;
  accountId: string;
  email: string;
  name: string;
}

export const User = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UserSession => {
    const request = ctx.switchToHttp().getRequest();
    return request.user;
  },
);
