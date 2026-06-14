import "dotenv/config";

import { db } from "./index";
import {
  dependencies,
  increments,
  kpis,
  products,
  type NewIncrement,
} from "./schema";

/**
 * Seeds the three demo products with realistic increments, KPIs and
 * within- and cross-product dependencies. Idempotent: wipes domain tables
 * first (cascades clean up children).
 */
async function seed() {
  console.log("🧹 Clearing existing data…");
  await db.delete(dependencies);
  await db.delete(kpis);
  await db.delete(increments);
  await db.delete(products);

  console.log("🌱 Inserting products…");
  const [suiteEpargne, apiSuite, packConnect] = await db
    .insert(products)
    .values([
      {
        name: "Suite Epargne",
        color: "#7c3aed",
        owner: "Camille Laurent",
        description:
          "Parcours d'épargne digital : souscription, simulation et gestion documentaire pour les clients particuliers.",
        status: "active",
        strategicHorizon: "2026 — Croissance acquisition",
      },
      {
        name: "API Suite",
        color: "#b8860b",
        owner: "Idriss Benali",
        description:
          "Plateforme d'APIs partenaires : agrégation de contrats, authentification et événements temps réel.",
        status: "active",
        strategicHorizon: "2026 — Ouverture partenaires",
      },
      {
        name: "Pack Connect",
        color: "#059669",
        owner: "Sophie Marchand",
        description:
          "Espaces web clients : portails self-service, tableau de bord unifié et notifications.",
        status: "discovery",
        strategicHorizon: "2026 — Expérience client",
      },
    ])
    .returning();

  console.log("🌱 Inserting increments…");
  const incrementValues: NewIncrement[] = [
    // --- Suite Epargne ---
    {
      productId: suiteEpargne.id,
      title: "Refonte tunnel souscription",
      description:
        "Nouveau parcours de souscription en 4 étapes, mobile-first, avec signature électronique.",
      startDate: "2026-01-15",
      endDate: "2026-05-30",
      status: "in_progress",
      value: 850000,
      cost: 320000,
      owner: "Camille Laurent",
      confidence: 65,
      riskLevel: "high",
      priority: "critical",
      effort: 55,
      progress: 45,
      tags: ["acquisition", "mobile", "conversion"],
      targetSegment: "Particuliers",
      businessGoal: "Augmenter le taux de conversion de souscription",
    },
    {
      productId: suiteEpargne.id,
      title: "Simulation rendement personnalisée",
      description:
        "Simulateur de rendement basé sur le profil de risque et les objectifs du client.",
      startDate: "2026-05-01",
      endDate: "2026-08-15",
      status: "planned",
      value: 420000,
      cost: 180000,
      owner: "Nadia Cherif",
      confidence: 75,
      riskLevel: "medium",
      priority: "high",
      effort: 30,
      progress: 0,
      tags: ["engagement", "simulation"],
      targetSegment: "Particuliers",
      businessGoal: "Améliorer l'engagement avant souscription",
    },
    {
      productId: suiteEpargne.id,
      title: "Coffre documentaire",
      description:
        "Espace sécurisé de stockage et partage des documents contractuels du client.",
      startDate: "2026-06-01",
      endDate: "2026-10-31",
      status: "planned",
      value: 300000,
      cost: 210000,
      owner: "Camille Laurent",
      confidence: 60,
      riskLevel: "medium",
      priority: "medium",
      effort: 35,
      progress: 0,
      tags: ["documents", "sécurité"],
      targetSegment: "Particuliers",
      businessGoal: "Réduire les sollicitations support liées aux documents",
    },
    // --- API Suite ---
    {
      productId: apiSuite.id,
      title: "API d'agrégation contrats",
      description:
        "API unifiée d'agrégation des contrats clients multi-produits pour les partenaires.",
      startDate: "2025-11-01",
      endDate: "2026-03-31",
      status: "in_progress",
      value: 690000,
      cost: 260000,
      owner: "Idriss Benali",
      confidence: 80,
      riskLevel: "medium",
      priority: "high",
      effort: 40,
      progress: 70,
      tags: ["partenaires", "data"],
      targetSegment: "Partenaires B2B",
      businessGoal: "Permettre l'agrégation de contrats par les partenaires",
    },
    {
      productId: apiSuite.id,
      title: "Authentification partenaires v2",
      description:
        "OAuth2 / OIDC pour partenaires avec scopes granulaires et rotation de clés.",
      startDate: "2025-12-01",
      endDate: "2026-04-30",
      status: "in_progress",
      value: 540000,
      cost: 230000,
      owner: "Léa Fontaine",
      confidence: 70,
      riskLevel: "high",
      priority: "critical",
      effort: 45,
      progress: 55,
      tags: ["sécurité", "partenaires", "auth"],
      targetSegment: "Partenaires B2B",
      businessGoal: "Sécuriser et industrialiser l'accès partenaires",
    },
    {
      productId: apiSuite.id,
      title: "Webhooks événements client",
      description:
        "Diffusion temps réel des événements client (souscription, sinistre, document) aux partenaires.",
      startDate: "2026-05-01",
      endDate: "2026-09-30",
      status: "planned",
      value: 360000,
      cost: 150000,
      owner: "Idriss Benali",
      confidence: 65,
      riskLevel: "medium",
      priority: "medium",
      effort: 28,
      progress: 0,
      tags: ["temps-réel", "partenaires"],
      targetSegment: "Partenaires B2B",
      businessGoal: "Réduire la latence d'intégration des partenaires",
    },
    // --- Pack Connect ---
    {
      productId: packConnect.id,
      title: "Dashboard client unifié",
      description:
        "Tableau de bord agrégeant tous les contrats et indicateurs clés du client en un écran.",
      startDate: "2026-04-01",
      endDate: "2026-08-31",
      status: "in_progress",
      value: 720000,
      cost: 300000,
      owner: "Sophie Marchand",
      confidence: 70,
      riskLevel: "medium",
      priority: "high",
      effort: 50,
      progress: 25,
      tags: ["self-service", "dashboard"],
      targetSegment: "Clients web",
      businessGoal: "Augmenter la rétention via la visibilité client",
    },
    {
      productId: packConnect.id,
      title: "Centre de notifications",
      description:
        "Préférences et diffusion multi-canal (email, push, in-app) des notifications client.",
      startDate: "2026-06-15",
      endDate: "2026-10-15",
      status: "planned",
      value: 280000,
      cost: 160000,
      owner: "Yanis Roux",
      confidence: 60,
      riskLevel: "medium",
      priority: "medium",
      effort: 26,
      progress: 0,
      tags: ["engagement", "notifications"],
      targetSegment: "Clients web",
      businessGoal: "Augmenter le réengagement des clients dormants",
    },
    {
      productId: packConnect.id,
      title: "Gestion documentaire client",
      description:
        "Brique documentaire partagée (upload, classement, partage) réutilisable par les autres produits.",
      startDate: "2025-12-15",
      endDate: "2026-04-15",
      status: "in_progress",
      value: 410000,
      cost: 190000,
      owner: "Sophie Marchand",
      confidence: 75,
      riskLevel: "low",
      priority: "high",
      effort: 32,
      progress: 60,
      tags: ["documents", "plateforme"],
      targetSegment: "Clients web",
      businessGoal: "Mutualiser la gestion documentaire entre produits",
    },
  ];

  const insertedIncrements = await db
    .insert(increments)
    .values(incrementValues)
    .returning();

  const byTitle = new Map(insertedIncrements.map((i) => [i.title, i]));
  const id = (title: string) => {
    const inc = byTitle.get(title);
    if (!inc) throw new Error(`Seed error: increment "${title}" not found`);
    return inc.id;
  };

  console.log("🌱 Inserting KPIs…");
  await db.insert(kpis).values([
    {
      incrementId: id("Refonte tunnel souscription"),
      label: "Taux de conversion",
      target: "18",
      current: "12",
      unit: "%",
    },
    {
      incrementId: id("Refonte tunnel souscription"),
      label: "Temps moyen de souscription",
      target: "5",
      current: "9",
      unit: "min",
    },
    {
      incrementId: id("Simulation rendement personnalisée"),
      label: "Taux d'utilisation du simulateur",
      target: "40",
      current: "0",
      unit: "%",
    },
    {
      incrementId: id("API d'agrégation contrats"),
      label: "Partenaires intégrés",
      target: "12",
      current: "5",
      unit: "partenaires",
    },
    {
      incrementId: id("Authentification partenaires v2"),
      label: "Disponibilité auth",
      target: "99.9",
      current: "99.5",
      unit: "%",
    },
    {
      incrementId: id("Dashboard client unifié"),
      label: "Visites mensuelles",
      target: "120000",
      current: "45000",
      unit: "visites",
    },
    {
      incrementId: id("Gestion documentaire client"),
      label: "Documents traités",
      target: "500000",
      current: "210000",
      unit: "docs",
    },
  ]);

  console.log("🌱 Inserting dependencies…");
  await db.insert(dependencies).values([
    // Mandated cross-product dependencies
    {
      sourceIncrementId: id("Refonte tunnel souscription"),
      targetIncrementId: id("Authentification partenaires v2"),
      type: "depends_on",
      criticality: "high",
    },
    {
      sourceIncrementId: id("Dashboard client unifié"),
      targetIncrementId: id("API d'agrégation contrats"),
      type: "depends_on",
      criticality: "high",
    },
    {
      sourceIncrementId: id("Coffre documentaire"),
      targetIncrementId: id("Gestion documentaire client"),
      type: "depends_on",
      criticality: "medium",
    },
    // Within-product dependency
    {
      sourceIncrementId: id("Simulation rendement personnalisée"),
      targetIncrementId: id("Refonte tunnel souscription"),
      type: "depends_on",
      criticality: "medium",
    },
    // Another cross-product dependency
    {
      sourceIncrementId: id("Centre de notifications"),
      targetIncrementId: id("Webhooks événements client"),
      type: "depends_on",
      criticality: "medium",
    },
    // "blocks" example (cross-product)
    {
      sourceIncrementId: id("Authentification partenaires v2"),
      targetIncrementId: id("Centre de notifications"),
      type: "blocks",
      criticality: "medium",
    },
    // "relates_to" example (within API Suite)
    {
      sourceIncrementId: id("Webhooks événements client"),
      targetIncrementId: id("API d'agrégation contrats"),
      type: "relates_to",
      criticality: "low",
    },
  ]);

  console.log("✅ Seed complete:");
  console.log(`   • ${3} products`);
  console.log(`   • ${insertedIncrements.length} increments`);
  console.log(`   • 7 KPIs, 7 dependencies (4 cross-product)`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  });
