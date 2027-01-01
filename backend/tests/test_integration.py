"""Points qui touchent plusieurs parties du backend."""

import pytest
from sqlalchemy.exc import IntegrityError

from app import horloge
from app.modeles import Extraction
from app.sti.masque import masquer_diagnostic


def test_une_seule_extraction_en_cours_garantie_par_la_base(bdd):
    for _ in range(2):
        bdd.add(Extraction(lancee_le=horloge.maintenant(), auteur="Administrateur"))
    with pytest.raises(IntegrityError):
        bdd.commit()


def test_le_caractere_nul_est_refuse(client):
    c = client("apprenant1")
    seance = c.post("/sessions").json()
    r = c.post(f"/sessions/{seance['id']}/messages", json={"texte": "bon\u0000jour"})
    assert (r.status_code, r.json()["code"]) == (422, "saisie_invalide")


def test_les_messages_de_saisie_nomment_le_champ_et_la_limite(client):
    c = client("apprenant1")
    adresse = f"/sessions/{c.post('/sessions').json()['id']}/actions"
    r = c.post(adresse, json={"type": "ajouter_hypothese", "cible": "x"})
    assert r.json()["message"] == "cible : 2 caractère(s) au minimum."
    assert c.post(adresse, json={"type": "autre", "cible": "x"}).json()["message"] == "type d'action inconnu."


def test_le_masque_garde_une_phrase_correcte():
    cas = {"pathologie": "Angine", "synonymes_diagnostic": [], "contenu": {"solution": {"diagnostic": "Angine"}}}
    assert masquer_diagnostic("Signes d'une angine, traiter l'angine", cas) == (
        "Signes de cette maladie, traiter cette maladie")
