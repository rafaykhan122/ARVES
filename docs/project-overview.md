# ARVES project overview

ARVES is an academic requirements engineering platform. Its aim is to make the path from a stakeholder's request to a reviewed requirement easier to follow. It does not replace engineering judgment.

[Setup](../README.md) · [Architecture](architecture/project-structure.md) · [Requirements and acceptance evidence](requirements-register.md) · [Contributing](../CONTRIBUTING.md)

**How to read this overview:** Implemented means a workflow exists in source. Accepted means the register records a verdict for a specific scope. Partial means only some capabilities exist. Planned work is a goal; deferred checks remain outstanding even if related code exists.

## 1. Project Overview

ARVES (AI-Assisted Intelligent Requirements & Validation Platform) is a web-based software engineering platform that aims to improve how software requirements are collected, organized, analyzed, validated, and documented.

In traditional software development, requirements are frequently collected through meetings, informal conversations, emails, and unstructured documents. These approaches can lead to incomplete specifications, unclear expectations, duplicated requirements, inconsistencies, and misunderstandings between clients and development teams.

ARVES is designed to address these challenges by combining a structured requirements management environment with AI-assisted requirements engineering capabilities.

The platform supports two primary user roles:

- **Requirements Engineer:** Manages software projects, organizes requirements, coordinates stakeholder participation, and oversees the requirements engineering process.
- **Client:** Participates in authorized projects, provides business context, and responds to clarification requests. Formal Client validation remains a roadmap goal.

ARVES is being developed incrementally. Its existing foundation includes secure authentication, role-based access control, project management, Client invitations, membership management, manual requirements management, and dedicated Engineer and Client workspaces.

Its planned AI capabilities will assist with requirement elicitation, extraction, quality analysis, clarification, documentation, and traceability.

## 2. Problem Statement

Software requirements are the foundation of successful software development.

However, requirements engineering faces several common challenges:

1. **Ambiguous Requirements:** Stakeholders describe expectations using unclear or subjective language.
2. **Incomplete Requirements:** Important system behaviors, constraints, and exceptional scenarios may be overlooked.
3. **Inconsistent Requirements:** Different stakeholders may provide conflicting information.
4. **Duplicate Requirements:** Repeated requirements increase documentation complexity.
5. **Communication Gaps:** Clients and Requirements Engineers may interpret the same requirement differently.
6. **Poor Traceability:** Requirements can become disconnected from use cases, acceptance criteria, and test cases.
7. **Time-Consuming Documentation:** Preparing structured Software Requirements Specifications (SRS) manually requires considerable effort.
8. **Limited Stakeholder Validation:** Clients may not have an effective process for reviewing and confirming requirements.

ARVES aims to provide a centralized, controlled, and AI-assisted environment for addressing these problems.

## 3. Project Objectives

The primary objective of ARVES is to develop an intelligent software requirements engineering platform that supports collaboration between Requirements Engineers and Clients.

Specific objectives include:

- Centralizing software project and requirement information.
- Providing secure, role-based collaboration.
- Supporting structured requirement collection and classification.
- Assisting with the extraction of software requirements from natural-language descriptions.
- Identifying ambiguity, duplication, inconsistencies, and missing information.
- Supporting requirement clarification and refinement.
- Incorporating human review and Client validation.
- Organizing approved requirements into controlled baselines.
- Supporting use case and acceptance criteria generation.
- Establishing requirement traceability.
- Supporting UML and test case generation.
- Automating structured SRS documentation and export.

These objectives represent the overall project vision, not a claim that every capability is currently implemented.

## 4. Who Is ARVES For?

### Requirements Engineers

ARVES provides a dedicated workspace for managing software projects and organizing their requirements.

The Requirements Engineer is responsible for project management, stakeholder invitations, requirement review, and the controlled progression of requirements through the engineering workflow.

### Clients and Stakeholders

Clients access projects through secure invitations.

Each Client can view only projects for which they have authorized membership. Clients can submit business needs and respond to Engineer questions. Formal validation of requirements is planned.

### Software Development Teams

Future ARVES deliverables are intended to help developers, analysts, testers, and project stakeholders work from clearer and more structured requirement specifications.

## 5. How ARVES Works

### Implemented workflow

**Step 1: Requirements Engineer Registration**

A Requirements Engineer creates an account using the public onboarding and registration process.

**Step 2: Email Verification and Login**

The account completes email verification before accessing protected features under the application's authentication policies.

**Step 3: Project Creation**

The Requirements Engineer creates a project and provides its name, description, and status.

**Step 4: Client Invitation**

The Engineer can invite a Client to participate in the project through a secure email invitation.

**Step 5: Client Registration or Sign-In**

A new Client can register through the invitation workflow. An existing Client can sign in using the shared authentication system.

**Step 6: Explicit Invitation Acceptance**

The Client explicitly accepts the valid invitation. Signing in alone does not activate project membership.

**Step 7: Membership Activation**

After successful acceptance, the Client gains access to the authorized project.

**Step 8: Project and Requirement Management**

The Engineer manages project details, members, invitations, and manually recorded requirements.

**Step 9: Role-Specific Dashboards**

Engineers and Clients use separate workspaces with access to information and actions appropriate to their roles.

**Step 10: Intake and review**

A Client can save a draft, attach supporting documents and submit the intake. An Engineer reviews submitted information and can ask the Client for clarification. A submission is not itself an approved requirement. Notifications and project activity help both roles follow the work.

### Planned AI-Assisted Workflow

The broader requirements engineering workflow is designed to support:

1. Initial project description.
2. AI-assisted stakeholder questioning.
3. Natural-language requirement extraction.
4. Classification of functional and non-functional requirements, business rules, and constraints.
5. Requirement quality analysis.
6. Ambiguity, conflict, and duplication detection.
7. Clarification questions.
8. Requirement refinement and version management.
9. Requirements Engineer review.
10. Client validation.
11. Requirements prioritization and baselining.
12. Use cases and acceptance criteria.
13. UML diagram generation.
14. Requirement-to-test traceability.
15. Software Requirements Specification generation.
16. Exportable requirements documentation.

AI-generated results are intended to support human decision-making rather than replace professional review.

## 6. Currently Implemented Features

### Authentication and Account Security

- Requirements Engineer registration.
- Invitation-based Client onboarding.
- Email verification.
- Shared login and logout workflows.
- Password recovery and reset.
- Remember Me and session restoration.
- Account switching.
- Role-aware authentication and navigation.
- Protected routes and backend authorization.
- User Profile and password management.

### Requirements Engineer Workspace

- Personalized dashboard.
- Project and requirement statistics.
- Quick Actions.
- Project status and requirement summaries.
- Project creation, editing, and deletion.
- Project search and status filtering.
- Dedicated project workspaces.
- Project membership and invitation management.
- Manual requirement creation, editing, and deletion.
- Requirement search, filtering, classification, and lifecycle status management.
- Notifications and account settings.

### Client Onboarding and Access

- Secure invitation inspection.
- New Client registration through an invitation.
- Existing Client sign-in and explicit invitation acceptance.
- Invitation expiration, revocation, and replay protection.
- Controlled project membership activation.
- Client-specific login redirection.
- Membership-scoped project access.
- Client project listing and project details.
- Client Dashboard and account navigation.
- Protection against access to unrelated projects and Engineer-only operations.

### Project collaboration

- Client intake drafts, submission review and supporting documents.
- Human clarification requests and responses, project activity and notifications.
- Project ownership.
- Client invitations.
- Pending and accepted invitation states.
- Active project memberships.
- Invitation resend and revocation.
- Email delivery failure handling and recovery.
- Separate tracking of pending invitations and active members.
- Project-level access control.

### Testing and Quality Assurance

- Backend regression tests.
- Playwright browser automation.
- Isolated PostgreSQL regression environment.
- Local SMTP capture for email testing.
- Authentication and authorization test scenarios.
- Invitation and membership security scenarios.
- Project and requirement workflow testing.
- Frontend linting, TypeScript checks, and production builds.

An earlier operator report recorded 20 passing Playwright scenarios. That result applies to the recorded run only. It is not acceptance of the current branch or of every browser, session or accessibility scenario.

## 7. Planned Features

The following major capabilities are part of the development roadmap:

### AI Requirement Elicitation

An AI-assisted interviewing process to help stakeholders explain their needs more clearly.

### Intelligent Requirement Extraction

Identification and structuring of requirements from natural-language project descriptions.

### Requirement Quality Verification

Analysis of ambiguity, completeness, consistency, duplication, conflicts, and testability.

### Interactive Clarification

Automated generation of questions about uncertain or incomplete requirements. The human question and response workflow is already implemented.

### Requirement Refinement and Approval

Controlled editing, review, prioritization, version history, and Client validation.

### Requirements Baselining

Creation of approved requirement baselines for downstream software engineering work.

### UML and Use Case Generation

Assistance with use case descriptions and appropriate UML models.

### Traceability and Test Cases

Linking requirements with acceptance criteria, use cases, and verification artifacts.

### SRS Generation

Preparation of structured Software Requirements Specification documents.

### Reporting and Export

Exporting approved requirements documentation into supported formats, including planned PDF and DOCX outputs.

## 8. Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | Next.js | Web application framework |
| UI | React | Interactive user interfaces |
| Language | TypeScript | Typed frontend development |
| Styling | CSS / Tailwind CSS | Application styling |
| Backend | FastAPI | REST API services |
| Backend Language | Python | Server-side implementation |
| Database | PostgreSQL | Persistent application data |
| Database Migrations | Alembic | Schema version management |
| Authentication | Token and session-based authentication | Account and session security |
| Browser Testing | Playwright | End-to-end testing |
| Backend Testing | Pytest | API and service testing |
| Version Control | Git and GitHub | Source management and collaboration |
| Development IDE | Visual Studio Code | Development environment |

Future AI integration will be documented according to the models, providers, and evaluation techniques actually selected and implemented.

## 9. System Architecture

ARVES follows a separated frontend-backend architecture within a single repository.

**Frontend:** The Next.js application provides the graphical interface, client-side interactions, dashboards, and API integration.

**Backend:** FastAPI handles business logic, authentication, authorization, project operations, invitation workflows, requirement operations, and data access.

**Database:** PostgreSQL stores accounts, projects, requirements, memberships, invitation records, notifications, and relevant authentication information.

### High-Level Architecture

```text
                  USERS
                    |
        +-----------+-----------+
        |                       |
 Requirements Engineer        Client
        |                       |
        +-----------+-----------+
                    |
          Next.js / React
               Frontend
                    |
              REST APIs
                    |
            FastAPI Backend
                    |
        Authentication & RBAC
                    |
          Business Services
                    |
              PostgreSQL

    Planned AI Requirements Services
       (Future Development)
```

The application enforces authorization on the backend. Hiding a frontend action is not treated as sufficient access control.

## 10. Working with the repository

Use the [code placement guide](architecture/project-structure.md) to find a module and the [migration map](architecture/structure-migration-map.md) to interpret older paths. Follow the [README](../README.md) for setup. The [contribution guide](../CONTRIBUTING.md) covers isolated tests, branch selection, review and attribution.

## 11. Security Principles

ARVES is designed around the following principles:

- Role-based access control.
- Backend-enforced authorization.
- Project ownership verification.
- Active-membership-based Client access.
- Invitation token security.
- Explicit Client acceptance.
- Secure account verification.
- Protected session management.
- Prevention of unrelated-project access.
- Controlled requirement visibility.
- Separation of application and test databases.
- Protection of credentials and sensitive information.

Security-related changes should be accompanied by appropriate backend and browser regression tests.

## 12. Development Roadmap

| Phase | Scope | Current status |
|---|---|---|
| A | Authentication, Roles, Project Foundation, Dashboards | Core implementation; final acceptance review ongoing |
| B | Extended Engineer-Client Collaboration | Partial: intake, review, documents and human clarification implemented; broader acceptance pending |
| C | AI-Assisted Requirement Elicitation | Planned |
| D | Intelligent Requirement Extraction | Planned |
| E | AI Requirement Quality Verification | Planned |
| F | Clarification and Resolution | Human workflow in Phase B; AI-assisted clarification planned |
| G | Refinement and Versioning | Planned |
| H | Engineer Review and Client Validation | Intake review exists; formal requirement validation planned |
| I | Requirements Baselining | Planned |
| J | Use Cases and Acceptance Criteria | Planned |
| K | UML Diagram Generation | Planned |
| L | Traceability and Test Cases | Planned |
| M | Architecture and Technology Recommendations | Planned |
| N | SRS Generation | Planned |
| O | Document Export | Planned |
| P | Comprehensive Validation and Evaluation | Planned |
| Q | Deployment and Final Documentation | Planned |

The roadmap may be refined based on faculty feedback, technical evaluation, and development priorities.

## 13. Project team and collaboration

The project brings together frontend, backend, database and requirements engineering work. Git commits and pull requests record contributions. For supplied work, distinguish original implementation from later review, adaptation and verification. See [authorship and supplied work](../CONTRIBUTING.md#authorship-and-supplied-work).

## 14. Academic Purpose

ARVES is a Final Year Project for the BS Software Engineering program at Riphah International University, Islamabad.

Its academic focus includes applying software engineering principles to requirements elicitation, analysis, validation, traceability, human-AI collaboration, and software documentation.

The project also emphasizes practical engineering concerns such as access control, maintainable architecture, database persistence, automated testing, and controlled stakeholder collaboration.

The intended outcome is a functional and evaluated requirements engineering platform that demonstrates how AI can support software engineering activities while preserving human responsibility for final decisions.

## 15. Project Status and Disclaimer

**Development Status:** Active Development

ARVES is an academic software engineering project under ongoing development.

Implemented modules and planned AI capabilities are intentionally distinguished in this document.

The platform is not currently presented as a complete autonomous software generator. Its principal goal is to assist requirements engineering and validation, not to replace software developers or automatically deploy complete applications.

Features, integrations, and workflows may evolve throughout the development process.

---

**ARVES — From Stakeholder Ideas to Structured, Validated Software Requirements.**
