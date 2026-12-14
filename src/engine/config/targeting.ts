import type { RenamePair } from "../../contract/types";

export class FileTargeting {
  readonly #filesFlags: string[];
  readonly #filesFromPaths: string[];
  readonly #filesFromPresent: boolean;
  readonly #filesFromEmpty: boolean;
  readonly #legacyFiles: string[];
  readonly #legacyPresent: boolean;
  readonly #renamesFrom: string | undefined;
  readonly #renamePairs: RenamePair[];

  constructor(
    filesFlags: string[],
    filesFromPaths: string[],
    filesFromPresent: boolean,
    filesFromEmpty: boolean,
    legacyFiles: string[],
    legacyPresent: boolean,
    renamesFrom: string | undefined,
    renamePairs: RenamePair[],
  ) {
    this.#filesFlags = filesFlags;
    this.#filesFromPaths = filesFromPaths;
    this.#filesFromPresent = filesFromPresent;
    this.#filesFromEmpty = filesFromEmpty;
    this.#legacyFiles = legacyFiles;
    this.#legacyPresent = legacyPresent;
    this.#renamesFrom = renamesFrom;
    this.#renamePairs = renamePairs;
  }

  static empty(): FileTargeting {
    return new FileTargeting([], [], false, false, [], false, undefined, []);
  }

  static flags(filesFlags: string[]): FileTargeting {
    return new FileTargeting(
      filesFlags,
      [],
      false,
      false,
      [],
      false,
      undefined,
      [],
    );
  }

  static legacy(legacyFiles: string[]): FileTargeting {
    return new FileTargeting(
      [],
      [],
      false,
      false,
      legacyFiles,
      legacyFiles.length > 0,
      undefined,
      [],
    );
  }

  get filesFlags(): string[] {
    return this.#filesFlags;
  }

  get filesFromPaths(): string[] {
    return this.#filesFromPaths;
  }

  get filesFromPresent(): boolean {
    return this.#filesFromPresent;
  }

  get filesFromEmpty(): boolean {
    return this.#filesFromEmpty;
  }

  get legacyFiles(): string[] {
    return this.#legacyFiles;
  }

  get legacyPresent(): boolean {
    return this.#legacyPresent;
  }

  get renamesFrom(): string | undefined {
    return this.#renamesFrom;
  }

  get renamePairs(): RenamePair[] {
    return this.#renamePairs;
  }
}
