import LegalDocumentLayout from '../components/legal/LegalDocumentLayout.jsx'

function PrivacyPolicyPage() {
  return (
    <LegalDocumentLayout title="Política de Privacidade" appendix="Apêndice B" version="1.0">
      <p>Esta Política de Privacidade apresenta, de forma transparente, as práticas e diretrizes de tratamento de dados pessoais previstas para a plataforma BioCargo. O MVP acadêmico foi demonstrado em ambiente restrito e os testes informados utilizaram dados fictícios; portanto, este documento não declara que dados pessoais reais tenham sido coletados durante os testes. Antes da disponibilização pública, os campos de identificação e contato do controlador deverão ser preenchidos e o conteúdo deverá ser conferido em relação ao sistema efetivamente implantado.</p>

      <h2>1. Quem será responsável pelo tratamento</h2>
      <p><strong>Controlador:</strong> PENDENTE DE DEFINIÇÃO. <strong>Contato de privacidade:</strong> <a href="mailto:samy.fsrosa@senacsp.edu.br">samy.fsrosa@senacsp.edu.br</a>. A identificação deverá ser concluída antes da disponibilização pública.</p>

      <h2>2. Dados que poderão ser tratados</h2>
      <ul>
        <li><strong>Dados de cadastro e identificação:</strong> nome, CPF, CNPJ, razão social, nome fantasia e dados de contato, conforme o perfil e a necessidade.</li>
        <li><strong>Dados profissionais:</strong> informações de experiência, qualificações, capacitações e disponibilidade declaradas pelo prestador.</li>
        <li><strong>Dados de veículos:</strong> placa e características do veículo, além de informações documentais que venham a ser necessárias e justificadas.</li>
        <li><strong>Dados de uso e segurança:</strong> registros de autenticação, sessão, ações relevantes e informações técnicas necessárias à segurança e ao funcionamento.</li>
        <li><strong>Dados de demandas e interesses:</strong> origem, destino, tipo de transporte, descrição da carga, datas, períodos, valores informados e manifestações relacionadas.</li>
      </ul>
      <p>A plataforma deverá evitar a coleta de dados excessivos e não deverá solicitar dados sensíveis sem necessidade e base legal apropriada.</p>

      <h2>3. Finalidades e bases legais</h2>
      <p>Os dados poderão ser utilizados para criar e administrar contas, autenticar usuários, exibir perfis e veículos, publicar e consultar demandas, permitir manifestações de interesse, manter segurança, prevenir fraude, cumprir obrigações legais e atender solicitações dos titulares. A base legal deverá ser definida por finalidade, podendo incluir execução de procedimentos preliminares ou contrato, cumprimento de obrigação legal/regulatória, legítimo interesse após avaliação aplicável ou consentimento quando pertinente. O consentimento não será adotado automaticamente como base para todas as operações.</p>

      <h2>4. Compartilhamento</h2>
      <p>Em uma versão operacional, dados de perfis e veículos poderão ser exibidos a empresas cadastradas conforme permissões e finalidade da plataforma. Dados também poderão ser compartilhados com fornecedores de hospedagem, banco de dados, segurança e suporte, mediante contratos e controles adequados, ou com autoridades quando houver obrigação legal.</p>

      <h2>4. Armazenamento, segurança e retenção</h2>
      <p>A BioCargo deverá adotar medidas técnicas e administrativas proporcionais aos riscos, como controle de acesso por perfil, autenticação individual, proteção de credenciais, gestão de vulnerabilidades, registros de eventos, backups, criptografia em trânsito e procedimentos de resposta a incidentes. Os prazos de retenção deverão ser definidos por categoria de dado e finalidade, com eliminação ou anonimização quando não houver fundamento para conservação.</p>

      <h2>6. Direitos dos titulares</h2>
      <p>O titular poderá solicitar confirmação da existência de tratamento, acesso, correção, anonimização, bloqueio ou eliminação quando cabível, informação sobre compartilhamento, portabilidade nos termos da regulamentação, revogação do consentimento quando essa for a base utilizada e demais direitos previstos no artigo 18 da LGPD. Os pedidos deverão ser encaminhados ao canal de privacidade indicado pelo controlador.</p>

      <h2>7. Cookies e tecnologias semelhantes</h2>
      <p>Se a versão publicada utilizar cookies ou tecnologias de rastreamento, a política deverá informar quais são utilizados, suas finalidades, duração e opções de gerenciamento. Não se presume, nesta minuta, a existência de ferramentas de publicidade ou rastreamento.</p>

      <h2>8. Crianças e adolescentes</h2>
      <p>A plataforma é concebida para uso profissional por empresas e prestadores adultos. Caso venha a tratar dados de crianças ou adolescentes, será necessária avaliação específica e observância do melhor interesse e das regras legais aplicáveis.</p>

      <h2>9. Alterações e contato</h2>
      <p>Esta política deverá indicar data de atualização e canal de contato do controlador. <strong>Controlador:</strong> PENDENTE DE DEFINIÇÃO. <strong>Contato:</strong> <a href="mailto:samy.fsrosa@senacsp.edu.br">samy.fsrosa@senacsp.edu.br</a>. <strong>Encarregado, quando aplicável:</strong> PENDENTE DE DEFINIÇÃO. <strong>Data de vigência:</strong> PENDENTE DE DEFINIÇÃO.</p>
    </LegalDocumentLayout>
  )
}

export default PrivacyPolicyPage
