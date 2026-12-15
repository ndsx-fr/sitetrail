export interface Logger {
  info(message: string): void;
  warn(message: string): void;
}

export class ConsoleLogger implements Logger {
  constructor(private readonly quiet = false) {}
  info(message: string): void {
    if (!this.quiet) process.stderr.write(`${message}\n`);
  }
  warn(message: string): void {
    process.stderr.write(`warning: ${message}\n`);
  }
}

export const silentLogger: Logger = { info() {}, warn() {} };
