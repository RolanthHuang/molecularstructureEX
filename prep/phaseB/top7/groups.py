import numpy as np, json
nat=json.load(open('/home/claude/phaseB/top7/native.json')); C=np.array(nat['contacts'])
def R(a,b): return set(range(a,b+1))
b1,b2,a1,b3,a2,b4,b5=R(1,8),R(13,20),R(25,40),R(44,50),R(54,70),R(75,81),R(84,90)
G={'β1/β2 髮夾':(b1,b2),'α1 螺旋':(a1,a1),'α1 壓上 β1–β2':(a1,b1|b2),'β3/β5 配對':(b3,b5),'β4/β5 髮夾':(b4,b5),'α2 螺旋':(a2,a2),'α2 壓上 β3–β5':(a2,b3|b4|b5),'β1/β3 接縫':(b1,b3),'α1/α2 接縫':(a1,a2)}
masks={k:np.array([(i in a and j in b) or (i in b and j in a) for i,j in C]) for k,(a,b) in G.items()}
NH=R(0,43); CH=R(43,91)
halves={'N 端半（β1–β2–α1）':np.array([i in NH and j in NH for i,j in C]),'C 端半（β3–α2–β4–β5，即 CFr 片段）':np.array([i in CH and j in CH for i,j in C]),'兩半之間的接縫':np.array([(i in NH)!=(j in NH) for i,j in C])}
