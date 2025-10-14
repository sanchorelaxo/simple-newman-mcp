import { exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';

const execAsync = promisify(exec);

/**
 * PostmanUtils - Utility class for Postman API and Newman operations
 */
export class PostmanUtils {
  constructor(apiKey, workspaceDir = '/etc/newman') {
    this.apiKey = apiKey;
    this.workspaceDir = workspaceDir;
    this.baseUrl = 'https://api.getpostman.com';
  }

  /**
   * Make a request to Postman API
   */
  async makeRequest(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const headers = {
      'X-API-Key': this.apiKey,
      'Content-Type': 'application/json',
      ...options.headers
    };

    try {
      const response = await fetch(url, {
        ...options,
        headers
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Postman API error (${response.status}): ${errorBody}`);
      }

      return await response.json();
    } catch (error) {
      throw new Error(`Failed to make Postman API request: ${error.message}`);
    }
  }

  /**
   * Get all workspaces accessible to the user
   */
  async getWorkspaces() {
    try {
      const data = await this.makeRequest('/workspaces');
      return {
        success: true,
        workspaces: data.workspaces || []
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get all collections in a workspace
   */
  async getCollections(workspaceId = null) {
    try {
      let endpoint = '/collections';
      if (workspaceId) {
        endpoint = `/workspaces/${workspaceId}`;
        const data = await this.makeRequest(endpoint);
        return {
          success: true,
          collections: data.workspace?.collections || []
        };
      } else {
        const data = await this.makeRequest(endpoint);
        return {
          success: true,
          collections: data.collections || []
        };
      }
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get a specific collection by UID
   */
  async getCollection(collectionId) {
    try {
      const data = await this.makeRequest(`/collections/${collectionId}`);
      return {
        success: true,
        collection: data.collection || null
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Get local collection files from workspace directory
   */
  async getLocalCollections() {
    try {
      await fs.access(this.workspaceDir);
      const files = await fs.readdir(this.workspaceDir);
      const jsonFiles = files.filter(f => f.endsWith('.json') && !f.includes('environment'));
      
      const collections = await Promise.all(
        jsonFiles.map(async (file) => {
          try {
            const content = await fs.readFile(path.join(this.workspaceDir, file), 'utf-8');
            const json = JSON.parse(content);
            return {
              name: json.info?.name || file,
              uid: json.info?.uid || file,
              file: file,
              description: json.info?.description || ''
            };
          } catch (err) {
            return {
              name: file,
              uid: file,
              file: file,
              error: 'Failed to parse collection'
            };
          }
        })
      );

      return {
        success: true,
        collections
      };
    } catch (error) {
      return {
        success: false,
        error: error.message,
        collections: []
      };
    }
  }

  /**
   * Run a collection using Newman
   */
  async runCollection(collectionSource, options = {}) {
    try {
      const {
        environment = null,
        reporters = ['cli', 'junit'],
        iterationCount = 1,
        bail = false,
        outputFile = null
      } = options;

      // Determine if collection is a file path or UID
      const isLocalFile = collectionSource.endsWith('.json');
      const collectionPath = isLocalFile 
        ? path.join(this.workspaceDir, collectionSource)
        : collectionSource;

      // If it's a UID, download the collection first
      let actualCollectionPath = collectionPath;
      if (!isLocalFile) {
        const collectionData = await this.getCollection(collectionSource);
        if (!collectionData.success) {
          throw new Error(`Failed to fetch collection: ${collectionData.error}`);
        }
        
        // Save collection to temp file
        const tempFile = path.join(this.workspaceDir, `temp_${collectionSource}.json`);
        await fs.writeFile(tempFile, JSON.stringify(collectionData.collection, null, 2));
        actualCollectionPath = tempFile;
      }

      // Build Newman command
      const reporterOptions = {};
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const defaultOutputFile = outputFile || path.join(this.workspaceDir, `newman-report-${timestamp}.xml`);
      
      if (reporters.includes('junit')) {
        reporterOptions['junit'] = {
          export: defaultOutputFile
        };
      }

      // Run Newman programmatically
      const newman = (await import('newman')).default;
      
      return new Promise((resolve, reject) => {
        const runOptions = {
          collection: actualCollectionPath,
          reporters: reporters,
          reporter: reporterOptions,
          iterationCount: iterationCount,
          bail: bail
        };

        if (environment) {
          const envPath = environment.endsWith('.json')
            ? path.join(this.workspaceDir, environment)
            : environment;
          runOptions.environment = envPath;
        }

        newman.run(runOptions, (err, summary) => {
          // Clean up temp file if it was created
          if (!isLocalFile) {
            fs.unlink(actualCollectionPath).catch(() => {});
          }

          if (err) {
            reject(err);
          } else {
            const result = {
              success: true,
              summary: {
                stats: summary.run.stats,
                timings: summary.run.timings,
                failures: summary.run.failures || [],
                totalTests: summary.run.stats.tests?.total || 0,
                passedTests: summary.run.stats.tests?.passed || 0,
                failedTests: summary.run.stats.tests?.failed || 0
              },
              reportFile: reporters.includes('junit') ? defaultOutputFile : null
            };
            resolve(result);
          }
        });
      });
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Save a collection from Postman API to local file
   */
  async syncCollection(collectionId, fileName = null) {
    try {
      const result = await this.getCollection(collectionId);
      if (!result.success) {
        throw new Error(result.error);
      }

      const collection = result.collection;
      const name = fileName || `${collection.info.name.replace(/[^a-z0-9]/gi, '_')}.json`;
      const filePath = path.join(this.workspaceDir, name);

      await fs.writeFile(filePath, JSON.stringify(collection, null, 2));

      return {
        success: true,
        file: name,
        path: filePath
      };
    } catch (error) {
      return {
        success: false,
        error: error.message
      };
    }
  }
}

export default PostmanUtils;
