import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
  LoggerService,
} from '@nestjs/common';

@Catch(HttpException)
export class HttpExceptionFilter implements ExceptionFilter {
  constructor(private readonly logger: LoggerService) {}

  catch(exception: HttpException, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse();
    const request = ctx.getRequest();

    const status = exception.getStatus();
    const exceptionResponse = exception.getResponse();

    // Determine the error message
    const message =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : exceptionResponse['message'] || exception.message;

    // Customize the response
    const errorResponse = {
      statusCode: status,
      timestamp: new Date().toISOString(),
      path: request.url,
      method: request.method,
      message,
      ...(typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'activeBillingId' in exceptionResponse
        ? { activeBillingId: exceptionResponse['activeBillingId'] }
        : {}),
      ...(typeof exceptionResponse === 'object' &&
      exceptionResponse !== null &&
      'reversalItemId' in exceptionResponse
        ? { reversalItemId: exceptionResponse['reversalItemId'] }
        : {}),
    };
    this.logger.log(message, HttpExceptionFilter.name);
    response.status(status).json(errorResponse);
  }
}
