export class ErreurMetier extends Error {
  constructor(
    readonly statut: 400 | 401 | 403 | 404 | 409 | 422 | 500,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "ErreurMetier";
  }
}

export const introuvable = (quoi: string) => new ErreurMetier(404, "introuvable", `${quoi} introuvable.`);
export const interdit = (message = "Vous n'avez pas accès à cette ressource.") =>
  new ErreurMetier(403, "acces_refuse", message);
export const conflit = (code: string, message: string) => new ErreurMetier(409, code, message);
export const refusMetier = (code: string, message: string) => new ErreurMetier(422, code, message);
