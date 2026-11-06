// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthProvider";
import type { AuthContextValue } from "../auth/types";
const mocks=vi.hoisted(()=>({getSession:vi.fn(),signIn:vi.fn(),update:vi.fn(),profile:vi.fn(),rpc:vi.fn(),callback:null as null|((event:string,session:unknown)=>void)}));
vi.mock("../lib/supabase",()=>({supabaseConfigurationError:null,getSupabaseClient:()=>({
 auth:{getSession:mocks.getSession,signInWithPassword:mocks.signIn,updateUser:mocks.update,onAuthStateChange:(callback:typeof mocks.callback)=>{mocks.callback=callback;return {data:{subscription:{unsubscribe:vi.fn()}}};}},
 rpc:mocks.rpc,from:()=>({select:()=>({eq:()=>({maybeSingle:mocks.profile})})})
})}));
const user={id:"uuid",email:"old@example.test"};
const profile={id:"member",auth_user_id:"uuid",nome:"Olavo",email:user.email};
let root:Root,api:AuthContextValue;
function Probe(){api=useAuth();return <div>{api.member?.nome}</div>;}
beforeEach(async()=>{
 vi.clearAllMocks();mocks.getSession.mockResolvedValue({data:{session:{user}},error:null});mocks.rpc.mockResolvedValue({data:true,error:null});mocks.profile.mockResolvedValue({data:profile,error:null});mocks.signIn.mockResolvedValue({data:{user},error:null});
 const host=document.createElement("div");root=createRoot(host);await act(async()=>root.render(<AuthProvider><Probe/></AuthProvider>));
});
afterEach(async()=>{await act(async()=>root.unmount());});
it("solicitação pendente aceita não depende de carregar o perfil",async()=>{
 mocks.profile.mockResolvedValue({data:null,error:new Error("RLS indisponível")});
 mocks.update.mockResolvedValue({data:{user:{...user,new_email:"new@example.test"}},error:null});
 let result;await act(async()=>{await api.revalidatePassword("current");result=await api.updateEmail("new@example.test");});
 expect(result).toEqual({pending:true,profileRefreshFailed:false});expect(api.user?.email).toBe(user.email);expect(api.member?.id).toBe("member");
 expect(mocks.update).toHaveBeenCalledWith({email:"new@example.test"},{emailRedirectTo:new URL("/minha-conta",location.origin).href});
});
it("email confirmado continua aceito se o perfil falhar e mantém o UUID",async()=>{
 mocks.profile.mockResolvedValue({data:null,error:new Error("rede")});
 mocks.update.mockResolvedValue({data:{user:{...user,email:"new@example.test"}},error:null});
 let result;await act(async()=>{result=await api.updateEmail("new@example.test");});
 expect(result).toEqual({pending:false,profileRefreshFailed:true});expect(api.user?.email).toBe("new@example.test");expect(api.member?.authUserId).toBe(user.id);expect(api.authError).toBeNull();
});
it("distingue rejeição da senha e não solicita mudança",async()=>{
 mocks.signIn.mockResolvedValue({data:{user:null},error:new Error("Invalid login credentials")});
 await expect(api.revalidatePassword("wrong")).rejects.toThrow("Confirmação de senha:");expect(mocks.update).not.toHaveBeenCalled();
});
it("mantém erro de solicitação rejeitada por SMTP",async()=>{
 mocks.update.mockResolvedValue({data:{user:null},error:new Error("Error sending email")});
 await expect(api.updateEmail("new@example.test")).rejects.toThrow("Solicitação de email: Error sending email");expect(api.user?.email).toBe(user.email);
});
it("retorno confirmado recarrega perfil por UUID",async()=>{
 mocks.profile.mockResolvedValue({data:{...profile,email:"new@example.test"},error:null});
 mocks.update.mockResolvedValue({data:{user:{...user,email:"new@example.test"}},error:null});
 await act(async()=>{await api.updateEmail("new@example.test");});expect(api.member?.email).toBe("new@example.test");expect(api.member?.id).toBe("member");
});
