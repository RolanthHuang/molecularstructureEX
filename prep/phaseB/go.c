// Cα structure-based (Gō) model, Clementi–Nymeyer–Onuchic 2000 style.
// Langevin BAOAB integrator. Units: ε = kB = m = 1, length Å.
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>
#include <stdint.h>

#define MAXN 200
#define MAXC 2000
static int N, NC;
static double X0[MAXN][3];
static int ci[MAXC], cj[MAXC];
static double cs[MAXC];
static double r0[MAXN], th0[MAXN], ph0[MAXN];
static unsigned char isnat[MAXN][MAXN];
static int nli[MAXN*MAXN/2], nlj[MAXN*MAXN/2], nnl = 0; static long nlAge = 0;
static double Kb = 100, Ka = 20, K1 = 1.0, K3 = 0.5, SNN = 4.0;

static uint64_t rs = 88172645463325252ULL;
static inline double urand(void) { rs ^= rs << 13; rs ^= rs >> 7; rs ^= rs << 17; return ((rs >> 11) + 0.5) * (1.0 / 9007199254740992.0); }
static double gauss(void) {
  static int has = 0; static double g2;
  if (has) { has = 0; return g2; }
  double u1 = urand(), u2 = urand(), r = sqrt(-2 * log(u1));
  g2 = r * sin(2 * M_PI * u2); has = 1; return r * cos(2 * M_PI * u2);
}
static inline void sub(const double *a, const double *b, double *o) { o[0] = a[0] - b[0]; o[1] = a[1] - b[1]; o[2] = a[2] - b[2]; }
static inline double dot(const double *a, const double *b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
static inline void cross(const double *a, const double *b, double *o) { o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; }

static double angle(double X[][3], int i, double *a, double *b) {
  sub(X[i - 1], X[i], a); sub(X[i + 1], X[i], b);
  double c = dot(a, b) / sqrt(dot(a, a) * dot(b, b));
  if (c > 1) c = 1; if (c < -1) c = -1; return acos(c);
}
static double dihed(double X[][3], int i, double *F, double *G, double *H, double *A, double *B) {
  // atoms i, i+1, i+2, i+3
  sub(X[i], X[i + 1], F); sub(X[i + 1], X[i + 2], G); sub(X[i + 3], X[i + 2], H);
  cross(F, G, A); cross(H, G, B);
  double BxA[3]; cross(B, A, BxA);
  double g = sqrt(dot(G, G));
  return atan2(dot(BxA, G) / g, dot(A, B));
}

static double energy_force(double X[][3], double Fo[][3], double *Qout) {
  double E = 0; memset(Fo, 0, sizeof(double) * 3 * N);
  double d[3];
  for (int i = 0; i < N - 1; i++) {
    sub(X[i + 1], X[i], d); double r = sqrt(dot(d, d)), dr = r - r0[i];
    E += Kb * dr * dr; double f = -2 * Kb * dr / r;
    for (int k = 0; k < 3; k++) { Fo[i + 1][k] += f * d[k]; Fo[i][k] -= f * d[k]; }
  }
  for (int i = 1; i < N - 1; i++) {
    double a[3], b[3]; double th = angle(X, i, a, b), dt = th - th0[i];
    E += Ka * dt * dt; double dE = 2 * Ka * dt;
    double la = sqrt(dot(a, a)), lb = sqrt(dot(b, b)), c = cos(th), s = sin(th); if (s < 1e-6) s = 1e-6;
    for (int k = 0; k < 3; k++) {
      double fi = dE / s * (b[k] / (la * lb) - c * a[k] / (la * la));
      double fk = dE / s * (a[k] / (la * lb) - c * b[k] / (lb * lb));
      Fo[i - 1][k] += fi; Fo[i + 1][k] += fk; Fo[i][k] -= fi + fk;
    }
  }
  for (int i = 0; i < N - 3; i++) {
    double F[3], G[3], H[3], A[3], B[3];
    double ph = dihed(X, i, F, G, H, A, B), dp = ph - ph0[i];
    E += K1 * (1 - cos(dp)) + K3 * (1 - cos(3 * dp));
    double dE = K1 * sin(dp) + 3 * K3 * sin(3 * dp);
    double A2 = dot(A, A), B2 = dot(B, B), g = sqrt(dot(G, G));
    double fg = dot(F, G), hg = dot(H, G);
    for (int k = 0; k < 3; k++) {
      double d1 = -g / A2 * A[k];
      double d4 = g / B2 * B[k];
      double d2 = g / A2 * A[k] + fg / (A2 * g) * A[k] - hg / (B2 * g) * B[k];
      double d3 = -g / B2 * B[k] - fg / (A2 * g) * A[k] + hg / (B2 * g) * B[k];
      Fo[i][k] -= dE * d1; Fo[i + 1][k] -= dE * d2; Fo[i + 2][k] -= dE * d3; Fo[i + 3][k] -= dE * d4;
    }
  }
  int formed = 0;
  for (int c = 0; c < NC; c++) {
    int i = ci[c], j = cj[c]; sub(X[j], X[i], d); double r2 = dot(d, d), r = sqrt(r2);
    double sr2 = cs[c] * cs[c] / r2, sr10 = sr2 * sr2 * sr2 * sr2 * sr2, sr12 = sr10 * sr2;
    E += 5 * sr12 - 6 * sr10;
    double f = (60 * sr12 - 60 * sr10) / r2;
    for (int k = 0; k < 3; k++) { Fo[j][k] += f * d[k]; Fo[i][k] -= f * d[k]; }
    if (r < 1.2 * cs[c]) formed++;
  }
  double s2 = SNN * SNN;
  if (nlAge++ % 10 == 0) {  // neighbor list, cutoff 10 Å + 6 Å skin
    nnl = 0;
    for (int i = 0; i < N; i++) for (int j = i + 4; j < N; j++) {
      if (isnat[i][j]) continue; sub(X[j], X[i], d);
      if (dot(d, d) < 256.0) { nli[nnl] = i; nlj[nnl] = j; nnl++; }
    }
  }
  for (int p = 0; p < nnl; p++) {
    int i = nli[p], j = nlj[p];
    sub(X[j], X[i], d); double r2 = dot(d, d); if (r2 > 100.0) continue;
    double sr2 = s2 / r2, sr6 = sr2 * sr2 * sr2, sr12 = sr6 * sr6;
    E += sr12; double f = 12 * sr12 / r2;
    for (int k = 0; k < 3; k++) { Fo[j][k] += f * d[k]; Fo[i][k] -= f * d[k]; }
  }
  if (Qout) *Qout = (double)formed / NC;
  return E;
}

static double rg(double X[][3]) {
  double c[3] = {0, 0, 0}; for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) c[k] += X[i][k] / N;
  double s = 0; for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) s += (X[i][k] - c[k]) * (X[i][k] - c[k]);
  return sqrt(s / N);
}

static double X[MAXN][3], V[MAXN][3], F[MAXN][3];
static double dt = 0.01, gam = 1.0;
static double Ecur, Qcur;

static void step(double T) {
  double c1 = exp(-gam * dt), c2 = sqrt((1 - c1 * c1) * T);
  for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) {
    V[i][k] += 0.5 * dt * F[i][k]; X[i][k] += 0.5 * dt * V[i][k];
    V[i][k] = c1 * V[i][k] + c2 * 1.7320508 * (2 * urand() - 1); X[i][k] += 0.5 * dt * V[i][k];
  }
  Ecur = energy_force(X, F, &Qcur);
  for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) V[i][k] += 0.5 * dt * F[i][k];
}

int main(int argc, char **argv) {
  FILE *fp = fopen(argv[1], "r");
  if (fscanf(fp, "%d %d", &N, &NC) != 2) return 1;
  for (int i = 0; i < N; i++) if (fscanf(fp, "%lf %lf %lf", &X0[i][0], &X0[i][1], &X0[i][2]) != 3) return 1;
  for (int c = 0; c < NC; c++) { if (fscanf(fp, "%d %d %lf", &ci[c], &cj[c], &cs[c]) != 3) return 1; isnat[ci[c]][cj[c]] = 1; }
  fclose(fp);
  double a[3], b[3], Fv[3], G[3], H[3], A[3], B[3];
  for (int i = 0; i < N - 1; i++) { sub(X0[i + 1], X0[i], a); r0[i] = sqrt(dot(a, a)); }
  for (int i = 1; i < N - 1; i++) th0[i] = angle(X0, i, a, b);
  for (int i = 0; i < N - 3; i++) ph0[i] = dihed(X0, i, Fv, G, H, A, B);
  const char *mode = argv[2];

  if (!strcmp(mode, "test")) {
    memcpy(X, X0, sizeof X); for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) X[i][k] += 0.3 * gauss();
    energy_force(X, F, NULL); double maxerr = 0, maxf = 0; static double Ft[MAXN][3];
    for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) {
      double h = 1e-5, s = X[i][k]; X[i][k] = s + h; double ep = energy_force(X, Ft, NULL);
      X[i][k] = s - h; double em = energy_force(X, Ft, NULL); X[i][k] = s;
      double fd = -(ep - em) / (2 * h); if (fabs(fd - F[i][k]) > maxerr) maxerr = fabs(fd - F[i][k]); if (fabs(F[i][k]) > maxf) maxf = fabs(F[i][k]);
    }
    printf("native E=%f  maxF=%f  maxerr=%g\n", energy_force(X0, Ft, NULL), maxf, maxerr);
    return 0;
  }
  double T = atof(argv[3]); rs ^= (uint64_t)atoll(argv[4]) * 2654435761ULL; for (int i = 0; i < 20; i++) urand();
  long nsteps = atol(argv[5]);
  const char *pre = argv[6];

  if (!strcmp(mode, "eq")) {  // equilibrium sampling: prints Q Rg E every 500 steps
    memcpy(X, X0, sizeof X); Ecur = energy_force(X, F, &Qcur);
    char fn[256]; sprintf(fn, "%s_eq.txt", pre); FILE *o = fopen(fn, "w");
    for (long s = 0; s < nsteps; s++) { step(T); if (s % 500 == 0) fprintf(o, "%.4f %.3f %.3f\n", Qcur, rg(X), Ecur); }
    fclose(o); return 0;
  }
  if (!strcmp(mode, "fold")) {
    // 1) denature at high T from native, 2) quench to T, record until folded, 3) anneal
    double Thigh = atof(argv[7]); long save = atol(argv[8]);
    memcpy(X, X0, sizeof X); Ecur = energy_force(X, F, &Qcur);
    for (long s = 0; s < 400000; s++) step(Thigh);
    // continue at high T until clearly unfolded
    for (long s = 0; s < 2000000 && (Qcur > 0.08 || rg(X) < 20); s++) step(Thigh);
    char fn[256]; sprintf(fn, "%s_traj.bin", pre); FILE *ob = fopen(fn, "wb");
    sprintf(fn, "%s_log.txt", pre); FILE *ol = fopen(fn, "w");
    long s = 0, foldedAt = -1; float buf[MAXN * 3];
    for (; s < nsteps; s++) {
      step(T);
      if (s % save == 0) {
        for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) buf[i * 3 + k] = (float)X[i][k];
        fwrite(buf, sizeof(float), N * 3, ob); fprintf(ol, "%ld %.4f %.3f %.3f %.2f\n", s, Qcur, rg(X), Ecur, T);
      }
      if (foldedAt < 0 && Qcur > 0.9) foldedAt = s;
      if (foldedAt >= 0 && s - foldedAt > 60000) break;
    }
    // anneal to low T
    long na = 80000;
    for (long t = 0; t < na; t++, s++) {
      double Tt = T + (0.05 - T) * (double)t / na; step(Tt);
      if (s % save == 0) {
        for (int i = 0; i < N; i++) for (int k = 0; k < 3; k++) buf[i * 3 + k] = (float)X[i][k];
        fwrite(buf, sizeof(float), N * 3, ob); fprintf(ol, "%ld %.4f %.3f %.3f %.2f\n", s, Qcur, rg(X), Ecur, Tt);
      }
    }
    fclose(ob); fclose(ol);
    printf("%s foldedAt=%ld total=%ld\n", pre, foldedAt, s);
    return 0;
  }
  if (!strcmp(mode, "fpt")) {  // first-passage folding time from a fresh high-T denatured state; args: T seed maxsteps pre Thigh Qf
    double Thigh = atof(argv[7]), Qf = atof(argv[8]);
    memcpy(X, X0, sizeof X); Ecur = energy_force(X, F, &Qcur);
    for (long s = 0; s < 300000; s++) step(Thigh);
    for (long s = 0; s < 2000000 && (Qcur > 0.1 || rg(X) < 18); s++) step(Thigh);
    double q0 = Qcur, g0 = rg(X); long s = 0; double qs = Qcur;
    for (; s < nsteps; s++) { step(T); qs = 0.995 * qs + 0.005 * Qcur; if (qs >= Qf) break; }
    printf("%s %ld %d %.3f %.2f\n", pre, s, s < nsteps, q0, g0);
    return 0;
  }
  return 1;
}
