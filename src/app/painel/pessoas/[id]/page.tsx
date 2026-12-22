import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Cabecalho, Carregando, Cartao } from "@/components/ui";
import { exigirPermissao } from "@/lib/auth";
import { igrejasDoPainel } from "@/lib/painel";
import { igrejasCom, pode } from "@/lib/permissoes";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { CriarLogin } from "../../configuracoes/forms";
import { FormPessoa } from "../form";

export const metadata = { title: "Pessoa" };

export default function PessoaPage({ params }: PageProps<"/painel/pessoas/[id]">) {
  return <Suspense fallback={<Carregando />}><Pessoa params={params} /></Suspense>;
}

type Nome = { nome: string };
const LINK = "font-medium underline-offset-2 hover:underline";

/** Ficha única: o cadastro e tudo que a pessoa faz na igreja. Cada bloco respeita a permissão da área dele. */
async function Pessoa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const u = await exigirPermissao(["pessoas.ver", "pessoas.editar"]);
  const db = supabaseAdmin();
  const { data: p } = await db.from("pessoas").select("id, nome, cpf, telefone, email, data_nascimento, sexo, auth_user_id, vinculos(igreja_id, status, igrejas(nome))").eq("id", id).maybeSingle();
  if (!p || !p.vinculos.some((v) => pode(u.permissoes, v.igreja_id, ["pessoas.ver", "pessoas.editar"]))) notFound();
  const edita = p.vinculos.some((v) => pode(u.permissoes, v.igreja_id, "pessoas.editar"));
  const em = {
    celulas: igrejasCom(u.permissoes, ["celulas.ver", "celulas.editar"]),
    ministerios: igrejasCom(u.permissoes, ["ministerios.ver", "ministerios.editar"]),
    escola: igrejasCom(u.permissoes, ["escola.ver", "escola.editar"]),
    eventos: igrejasCom(u.permissoes, ["eventos.ver", "eventos.editar"]),
    acessos: igrejasCom(u.permissoes, "config.acessos"),
  };
  const [{ lista }, { data: celulas }, { data: ministerios }, { data: turmas }, { data: inscricoes }, { data: acessos }] = await Promise.all([
    igrejasDoPainel(u),
    db.from("celula_participantes").select("funcao, celulas!inner(id, nome, igreja_id)").eq("pessoa_id", id).is("ate", null).in("celulas.igreja_id", em.celulas),
    db.from("ministerio_membros").select("funcao, ministerios!inner(id, nome, igreja_id)").eq("pessoa_id", id).neq("status", "saiu").in("ministerios.igreja_id", em.ministerios),
    db.from("escola_matriculas").select("status, escola_turmas!inner(id, nome, igreja_id)").eq("pessoa_id", id).in("escola_turmas.igreja_id", em.escola),
    db.from("inscricoes").select("id, status, eventos!inner(id, nome, igreja_id)").eq("pessoa_id", id).neq("status", "cancelada").in("eventos.igreja_id", em.eventos),
    em.acessos.length ? db.from("acessos").select("id, igreja_id, perfis(nome), igrejas(nome)").eq("pessoa_id", id).or(`igreja_id.is.null,igreja_id.in.(${em.acessos.join(",")})`) : Promise.resolve({ data: [] }),
  ]);
  type Alvo = { id: string; nome: string };
  const blocos: { nome: string; itens: { id: string; href: string; texto: string; extra: string }[] }[] = [
    { nome: "Célula", itens: (celulas ?? []).map((c) => { const a = c.celulas as unknown as Alvo; return { id: a.id, href: `/painel/celulas/${a.id}`, texto: a.nome, extra: c.funcao.replace("lider_treinamento", "líder em treinamento").replace(/^lider$/, "líder") }; }) },
    { nome: "Ministérios", itens: (ministerios ?? []).map((m) => { const a = m.ministerios as unknown as Alvo; return { id: a.id, href: `/painel/ministerios/${a.id}`, texto: a.nome, extra: m.funcao.replace("lider", "líder") }; }) },
    { nome: "Escola", itens: (turmas ?? []).map((t) => { const a = t.escola_turmas as unknown as Alvo; return { id: a.id, href: `/painel/escola/turma/${a.id}`, texto: a.nome, extra: t.status }; }) },
    { nome: "Eventos", itens: (inscricoes ?? []).map((i) => { const a = i.eventos as unknown as Alvo; return { id: i.id, href: `/painel/eventos/${a.id}`, texto: a.nome, extra: i.status }; }) },
    { nome: "Acesso ao painel", itens: (acessos ?? []).map((a) => ({ id: a.id, href: "/painel/configuracoes/acessos", texto: (a.perfis as unknown as Nome).nome, extra: (a.igrejas as unknown as Nome | null)?.nome ?? "todas as igrejas" })) },
  ].filter((b) => b.itens.length);

  return (
    <>
      <Cabecalho titulo={p.nome} voltar="/painel/pessoas" />
      <div className="grid gap-4 lg:grid-cols-[2fr_1fr] lg:items-start">
        <Cartao>
          {edita ? (
            <FormPessoa
              pessoa={{ id: p.id, nome: p.nome, cpf: p.cpf, telefone: p.telefone, email: p.email, data_nascimento: p.data_nascimento, sexo: p.sexo }}
              igrejas={lista.filter((i) => pode(u.permissoes, i.id, "pessoas.editar")).map((i) => ({ id: i.id, nome: i.nome, status: p.vinculos.find((v) => v.igreja_id === i.id)?.status ?? "" }))}
            />
          ) : (
            <dl className="grid grid-cols-2 gap-3 text-sm [&_dt]:text-slate-500">
              <div><dt>Telefone</dt><dd>{p.telefone ?? "–"}</dd></div>
              <div><dt>E-mail</dt><dd>{p.email ?? "–"}</dd></div>
              <div><dt>CPF</dt><dd>{p.cpf ? `***.***.***-${p.cpf.slice(-2)}` : "–"}</dd></div>
              <div><dt>Nascimento</dt><dd>{p.data_nascimento?.split("-").reverse().join("/") ?? "–"}</dd></div>
              <div><dt>Vínculo</dt><dd>{p.vinculos.map((v) => `${v.status} (${(v.igrejas as unknown as Nome).nome})`).join(", ")}</dd></div>
            </dl>
          )}
        </Cartao>
        <div className="flex flex-col gap-4">
          {p.vinculos.some((v) => em.acessos.includes(v.igreja_id)) && (
            <Cartao>
              <h2 className="mb-1 text-sm text-slate-500">Login</h2>
              {p.auth_user_id ? <p className="text-sm">Já tem login.</p> : <CriarLogin pessoaId={p.id} email={p.email} />}
            </Cartao>
          )}
          {blocos.map((b) => (
            <Cartao key={b.nome}>
              <h2 className="mb-1 text-sm text-slate-500">{b.nome}</h2>
              <ul className="flex flex-col gap-1 text-sm">
                {b.itens.map((i) => <li key={i.id}><Link href={i.href} className={LINK}>{i.texto}</Link> <span className="text-slate-500">{i.extra}</span></li>)}
              </ul>
            </Cartao>
          ))}
        </div>
      </div>
    </>
  );
}
