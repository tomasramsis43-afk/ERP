import { ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { AllExceptionsFilter, TOO_MANY_REQUESTS_MESSAGE } from './all-exceptions.filter';

function hostFor(res: { status: jest.Mock; json: jest.Mock }): ArgumentsHost {
  const req = { method: 'GET', originalUrl: '/x', url: '/x' };
  return { switchToHttp: () => ({ getResponse: () => res, getRequest: () => req }) } as unknown as ArgumentsHost;
}

function mockResponse() {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('AllExceptionsFilter', () => {
  it('answers rate-limited requests with a bilingual 429 body', () => {
    const res = mockResponse();
    new AllExceptionsFilter().catch(new ThrottlerException(), hostFor(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(res.json.mock.calls[0][0].error).toEqual({ message: TOO_MANY_REQUESTS_MESSAGE });
  });

  it('leaves other HTTP errors untouched', () => {
    const res = mockResponse();
    new AllExceptionsFilter().catch(new HttpException('nope', HttpStatus.FORBIDDEN), hostFor(res));
    expect(res.status).toHaveBeenCalledWith(HttpStatus.FORBIDDEN);
    expect(res.json.mock.calls[0][0].error).toEqual({ message: 'nope' });
  });
});
