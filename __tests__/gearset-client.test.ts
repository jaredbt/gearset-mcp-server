/**
 * Basic tests for the Gearset client to verify setup
 */

import { GearsetClient } from '../lib/gearset-client';

describe('GearsetClient', () => {
  describe('constructor', () => {
    it('should create a new instance with API token', () => {
      const client = new GearsetClient('test-token');
      expect(client).toBeInstanceOf(GearsetClient);
    });

    it('should throw error for empty token', () => {
      expect(() => new GearsetClient('')).toThrow();
    });
  });

  describe('API methods', () => {
    let client: GearsetClient;

    beforeEach(() => {
      client = new GearsetClient('test-token');
    });

    it('should have getCIJobStatus method', () => {
      expect(typeof client.getCIJobStatus).toBe('function');
    });

    it('should have startCIJob method', () => {
      expect(typeof client.startCIJob).toBe('function');
    });

    it('should have getJobRunStatus method', () => {
      expect(typeof client.getJobRunStatus).toBe('function');
    });

    it('should have listCIJobs method', () => {
      expect(typeof client.listCIJobs).toBe('function');
    });
  });

  describe('path-parameter injection guard (SEC-2)', () => {
    let client: GearsetClient;

    beforeEach(() => {
      client = new GearsetClient('test-token');
    });

    it('rejects job IDs containing path separators before making a request', async () => {
      await expect(client.getCIJobStatus('../../operation/other/result')).rejects.toThrow(
        /path separators or traversal sequences/
      );
    });

    it('rejects job IDs containing traversal sequences', async () => {
      await expect(client.startCIJob('foo/..%2f')).rejects.toThrow(
        /path separators or traversal sequences/
      );
    });

    it('rejects empty identifiers', async () => {
      await expect(client.getCIJobStatus('')).rejects.toThrow(/non-empty string is required/);
      await expect(client.getCIJobStatus('   ')).rejects.toThrow(/non-empty string is required/);
    });

    it('rejects run request IDs containing separators', async () => {
      await expect(client.getCIJobRunStatus('valid-job', 'bad/run')).rejects.toThrow(
        /path separators or traversal sequences/
      );
    });

    it('rejects operation IDs containing backslashes', async () => {
      await expect(client.getOperationStatus('op\\bad')).rejects.toThrow(
        /path separators or traversal sequences/
      );
    });
  });
});
