import {
  PrismaClient,
  UserRole,
  UserStatus,
  AccessLevel,
  DocumentStatus,
  ActivityAction,
  TargetType,
} from '@prisma/client';
import bcrypt from 'bcryptjs';
import { s3Client } from '../src/lib/s3';
import { CreateBucketCommand, PutObjectCommand } from '@aws-sdk/client-s3';

const prisma = new PrismaClient();

async function initS3Bucket() {
  const bucketName = process.env.S3_BUCKET || 'dms-files';
  try {
    await s3Client.send(new CreateBucketCommand({ Bucket: bucketName }));
    console.log(`🪣 Initialized S3 bucket: ${bucketName}`);
  } catch (err: any) {
    // Ignore if bucket already exists
    if (err.name !== 'BucketAlreadyOwnedByYou' && err.name !== 'BucketAlreadyExists') {
      console.log(`ℹ️ S3 bucket note: ${err.message || err}`);
    }
  }
}

async function uploadSampleS3File(key: string, content: string, contentType: string) {
  const bucketName = process.env.S3_BUCKET || 'dms-files';
  try {
    await s3Client.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: key,
        Body: Buffer.from(content),
        ContentType: contentType,
      })
    );
  } catch (e) {
    // Non-blocking if S3 is down
  }
}

async function main() {
  console.log('🌱 Starting database seed...');

  // Clean existing data in order of foreign key dependencies
  await prisma.activityLog.deleteMany();
  await prisma.emailLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.folderPermission.deleteMany();
  await prisma.documentVersion.deleteMany();
  await prisma.document.deleteMany();
  await prisma.folder.deleteMany();
  await prisma.user.deleteMany();

  console.log('🧹 Cleaned existing database tables.');
  await initS3Bucket();

  // Password hash for all test accounts: "Password123!"
  const passwordHash = await bcrypt.hash('Password123!', 12);

  // 1. Create Users
  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@dms.internal',
      name: 'System Admin',
      passwordHash,
      role: UserRole.ADMIN,
      status: UserStatus.ACTIVE,
    },
  });

  const managerUser = await prisma.user.create({
    data: {
      email: 'manager@dms.internal',
      name: 'Sarah Connor (Manager)',
      passwordHash,
      role: UserRole.MANAGER,
      status: UserStatus.ACTIVE,
    },
  });

  const employee1 = await prisma.user.create({
    data: {
      email: 'john.doe@dms.internal',
      name: 'John Doe',
      passwordHash,
      role: UserRole.EMPLOYEE,
      status: UserStatus.ACTIVE,
    },
  });

  const employee2 = await prisma.user.create({
    data: {
      email: 'jane.smith@dms.internal',
      name: 'Jane Smith',
      passwordHash,
      role: UserRole.EMPLOYEE,
      status: UserStatus.ACTIVE,
    },
  });

  const invitedUser = await prisma.user.create({
    data: {
      email: 'alex.invited@dms.internal',
      name: 'Alex Rivera',
      passwordHash,
      role: UserRole.EMPLOYEE,
      status: UserStatus.INVITED,
    },
  });

  console.log('👤 Created 5 seed users:');
  console.log('   - Admin: admin@dms.internal / Password123!');
  console.log('   - Manager: manager@dms.internal / Password123!');
  console.log('   - Employee 1: john.doe@dms.internal / Password123!');
  console.log('   - Employee 2: jane.smith@dms.internal / Password123!');

  // 2. Create Root Folders
  const engineeringFolder = await prisma.folder.create({
    data: {
      name: 'Engineering',
      parentId: null,
      path: '', // Will be updated to /id/
      ownerId: adminUser.id,
    },
  });
  await prisma.folder.update({
    where: { id: engineeringFolder.id },
    data: { path: `/${engineeringFolder.id}/` },
  });

  const hrFolder = await prisma.folder.create({
    data: {
      name: 'Human Resources',
      parentId: null,
      path: '',
      ownerId: managerUser.id,
    },
  });
  await prisma.folder.update({
    where: { id: hrFolder.id },
    data: { path: `/${hrFolder.id}/` },
  });

  const financeFolder = await prisma.folder.create({
    data: {
      name: 'Finance & Accounting',
      parentId: null,
      path: '',
      ownerId: managerUser.id,
    },
  });
  await prisma.folder.update({
    where: { id: financeFolder.id },
    data: { path: `/${financeFolder.id}/` },
  });

  const marketingFolder = await prisma.folder.create({
    data: {
      name: 'Marketing Assets',
      parentId: null,
      path: '',
      ownerId: employee1.id,
    },
  });
  await prisma.folder.update({
    where: { id: marketingFolder.id },
    data: { path: `/${marketingFolder.id}/` },
  });

  // 3. Create Subfolders (Level 2)
  const archSubfolder = await prisma.folder.create({
    data: {
      name: 'Architecture & Specifications',
      parentId: engineeringFolder.id,
      path: `/${engineeringFolder.id}/`, // Temp
      ownerId: adminUser.id,
    },
  });
  await prisma.folder.update({
    where: { id: archSubfolder.id },
    data: { path: `/${engineeringFolder.id}/${archSubfolder.id}/` },
  });

  const apiSubfolder = await prisma.folder.create({
    data: {
      name: 'API Documentation',
      parentId: engineeringFolder.id,
      path: `/${engineeringFolder.id}/`,
      ownerId: employee1.id,
    },
  });
  await prisma.folder.update({
    where: { id: apiSubfolder.id },
    data: { path: `/${engineeringFolder.id}/${apiSubfolder.id}/` },
  });

  const onboardingSubfolder = await prisma.folder.create({
    data: {
      name: 'Onboarding & Policies',
      parentId: hrFolder.id,
      path: `/${hrFolder.id}/`,
      ownerId: managerUser.id,
    },
  });
  await prisma.folder.update({
    where: { id: onboardingSubfolder.id },
    data: { path: `/${hrFolder.id}/${onboardingSubfolder.id}/` },
  });

  const quarterlyReportsSubfolder = await prisma.folder.create({
    data: {
      name: 'Q1-Q4 Financial Reports 2026',
      parentId: financeFolder.id,
      path: `/${financeFolder.id}/`,
      ownerId: managerUser.id,
    },
  });
  await prisma.folder.update({
    where: { id: quarterlyReportsSubfolder.id },
    data: { path: `/${financeFolder.id}/${quarterlyReportsSubfolder.id}/` },
  });

  console.log('📁 Created folder hierarchy (4 root, 4 subfolders).');

  // 4. Create Permissions
  await prisma.folderPermission.createMany({
    data: [
      {
        folderId: engineeringFolder.id,
        role: UserRole.EMPLOYEE,
        level: AccessLevel.VIEW,
      },
      {
        folderId: engineeringFolder.id,
        userId: employee1.id,
        level: AccessLevel.EDIT,
      },
      {
        folderId: hrFolder.id,
        role: UserRole.MANAGER,
        level: AccessLevel.MANAGE,
      },
      {
        folderId: marketingFolder.id,
        userId: employee2.id,
        level: AccessLevel.EDIT,
      },
    ],
  });

  console.log('🔐 Created folder permission grants.');

  // 5. Create Documents and Versions
  // Document 1: System Architecture Diagram (AVAILABLE, 2 versions)
  const doc1 = await prisma.document.create({
    data: {
      name: 'System_Architecture_v2.pdf',
      folderId: archSubfolder.id,
      status: DocumentStatus.AVAILABLE,
      createdById: adminUser.id,
    },
  });

  const doc1_v1 = await prisma.documentVersion.create({
    data: {
      documentId: doc1.id,
      versionNumber: 1,
      s3Key: `documents/${doc1.id}/v1/System_Architecture_v1.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: BigInt(2_458_120),
      checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      uploadedById: adminUser.id,
      changeNote: 'Initial draft of system architecture diagram',
    },
  });

  const doc1_v2 = await prisma.documentVersion.create({
    data: {
      documentId: doc1.id,
      versionNumber: 2,
      s3Key: `documents/${doc1.id}/v2/System_Architecture_v2.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: BigInt(3_120_400),
      checksum: 'a8f5f167f44f4964e6c998dee827110c',
      uploadedById: adminUser.id,
      changeNote: 'Added BullMQ background workers & MinIO S3 layer',
    },
  });

  await uploadSampleS3File(doc1_v1.s3Key, '%PDF-1.4 Mock System Architecture v1 Document Content...', 'application/pdf');
  await uploadSampleS3File(doc1_v2.s3Key, '%PDF-1.4 Mock System Architecture v2 Document Content with S3 & BullMQ...', 'application/pdf');

  await prisma.document.update({
    where: { id: doc1.id },
    data: { currentVersionId: doc1_v2.id },
  });

  // Document 2: REST API Specification (AVAILABLE)
  const doc2 = await prisma.document.create({
    data: {
      name: 'OpenAPI_Specification_v1.json',
      folderId: apiSubfolder.id,
      status: DocumentStatus.AVAILABLE,
      createdById: employee1.id,
    },
  });

  const doc2_v1 = await prisma.documentVersion.create({
    data: {
      documentId: doc2.id,
      versionNumber: 1,
      s3Key: `documents/${doc2.id}/v1/OpenAPI_Specification_v1.json`,
      mimeType: 'application/json',
      sizeBytes: BigInt(45_200),
      checksum: 'd41d8cd98f00b204e9800998ecf8427e',
      uploadedById: employee1.id,
      changeNote: 'Initial OpenAPI 3.0 spec release',
    },
  });
  await uploadSampleS3File(doc2_v1.s3Key, JSON.stringify({ openapi: '3.0.0', info: { title: 'DMS API', version: '1.0.0' } }), 'application/json');

  await prisma.document.update({
    where: { id: doc2.id },
    data: { currentVersionId: doc2_v1.id },
  });

  // Document 3: Employee Handbook 2026 (AVAILABLE)
  const doc3 = await prisma.document.create({
    data: {
      name: 'Employee_Handbook_2026.docx',
      folderId: onboardingSubfolder.id,
      status: DocumentStatus.AVAILABLE,
      createdById: managerUser.id,
    },
  });

  const doc3_v1 = await prisma.documentVersion.create({
    data: {
      documentId: doc3.id,
      versionNumber: 1,
      s3Key: `documents/${doc3.id}/v1/Employee_Handbook_2026.docx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      sizeBytes: BigInt(1_850_000),
      checksum: '098f6bcd4621d373cade4e832627b4f6',
      uploadedById: managerUser.id,
      changeNote: '2026 company policy update',
    },
  });
  await uploadSampleS3File(doc3_v1.s3Key, 'Mock Employee Handbook 2026 document body content...', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

  await prisma.document.update({
    where: { id: doc3.id },
    data: { currentVersionId: doc3_v1.id },
  });

  // Document 4: Q1 Budget Forecast (AVAILABLE)
  const doc4 = await prisma.document.create({
    data: {
      name: 'Q1_Financial_Forecast_Master.xlsx',
      folderId: quarterlyReportsSubfolder.id,
      status: DocumentStatus.AVAILABLE,
      createdById: managerUser.id,
    },
  });

  const doc4_v1 = await prisma.documentVersion.create({
    data: {
      documentId: doc4.id,
      versionNumber: 1,
      s3Key: `documents/${doc4.id}/v1/Q1_Financial_Forecast_Master.xlsx`,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      sizeBytes: BigInt(4_500_300),
      checksum: '5d41402abc4b2a76b9719d911017c592',
      uploadedById: managerUser.id,
      changeNote: 'Final approved Q1 spreadsheet',
    },
  });
  await uploadSampleS3File(doc4_v1.s3Key, 'Mock Q1 Financial Forecast Spreadsheet Data...', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

  await prisma.document.update({
    where: { id: doc4.id },
    data: { currentVersionId: doc4_v1.id },
  });

  // Document 5: Brand Banner Assets (AVAILABLE, image)
  const doc5 = await prisma.document.create({
    data: {
      name: 'Company_Hero_Banner_Dark.png',
      folderId: marketingFolder.id,
      status: DocumentStatus.AVAILABLE,
      createdById: employee2.id,
    },
  });

  const doc5_v1 = await prisma.documentVersion.create({
    data: {
      documentId: doc5.id,
      versionNumber: 1,
      s3Key: `documents/${doc5.id}/v1/Company_Hero_Banner_Dark.png`,
      mimeType: 'image/png',
      sizeBytes: BigInt(8_900_120),
      checksum: '7d793037a0760186574b0282f2f435e7',
      uploadedById: employee2.id,
      changeNote: 'High-res hero image in 4K',
    },
  });
  await uploadSampleS3File(doc5_v1.s3Key, 'Mock PNG Image Content', 'image/png');

  await prisma.document.update({
    where: { id: doc5.id },
    data: { currentVersionId: doc5_v1.id },
  });

  // Document 6: Quarantined Suspicious Executable (QUARANTINED)
  const doc6 = await prisma.document.create({
    data: {
      name: 'invoice_attachment_unverified.exe',
      folderId: quarterlyReportsSubfolder.id,
      status: DocumentStatus.QUARANTINED,
      createdById: employee2.id,
    },
  });

  await prisma.documentVersion.create({
    data: {
      documentId: doc6.id,
      versionNumber: 1,
      s3Key: `documents/${doc6.id}/v1/invoice_attachment_unverified.exe`,
      mimeType: 'application/x-msdownload',
      sizeBytes: BigInt(512_000),
      checksum: '131562095f00e9987d609206d2d48074',
      uploadedById: employee2.id,
      changeNote: 'Quarantined by ClamAV virus scanner engine',
    },
  });

  // Document 7: Currently Uploading File (SCANNING)
  const doc7 = await prisma.document.create({
    data: {
      name: 'Large_Dataset_Backup_2026.zip',
      folderId: archSubfolder.id,
      status: DocumentStatus.SCANNING,
      createdById: adminUser.id,
    },
  });

  await prisma.documentVersion.create({
    data: {
      documentId: doc7.id,
      versionNumber: 1,
      s3Key: `documents/${doc7.id}/v1/Large_Dataset_Backup_2026.zip`,
      mimeType: 'application/zip',
      sizeBytes: BigInt(125_000_000),
      checksum: '1074a3f3b610c1285265ed65a12089f2',
      uploadedById: adminUser.id,
      changeNote: 'Multipart upload completed; pending ClamAV verification',
    },
  });

  console.log('📄 Created 7 documents (spanning AVAILABLE, QUARANTINED, SCANNING statuses).');

  // 6. Activity Logs
  await prisma.activityLog.createMany({
    data: [
      {
        actorId: adminUser.id,
        action: ActivityAction.LOGIN,
        targetType: TargetType.USER,
        targetId: adminUser.id,
        metadata: { ip: '127.0.0.1', userAgent: 'Mozilla/5.0' },
      },
      {
        actorId: adminUser.id,
        action: ActivityAction.UPLOAD,
        targetType: TargetType.DOCUMENT,
        targetId: doc1.id,
        metadata: { filename: 'System_Architecture_v2.pdf', version: 2 },
      },
      {
        actorId: managerUser.id,
        action: ActivityAction.UPLOAD,
        targetType: TargetType.DOCUMENT,
        targetId: doc4.id,
        metadata: { filename: 'Q1_Financial_Forecast_Master.xlsx', version: 1 },
      },
      {
        actorId: employee1.id,
        action: ActivityAction.DOWNLOAD,
        targetType: TargetType.DOCUMENT,
        targetId: doc1.id,
        metadata: { downloadIp: '127.0.0.1' },
      },
      {
        actorId: employee2.id,
        action: ActivityAction.UPLOAD,
        targetType: TargetType.DOCUMENT,
        targetId: doc6.id,
        metadata: { quarantineTriggered: true, virusName: 'Win32.TestMalware' },
      },
      {
        actorId: adminUser.id,
        action: ActivityAction.PERMISSION_CHANGE,
        targetType: TargetType.FOLDER,
        targetId: engineeringFolder.id,
        metadata: { grantedToRole: UserRole.EMPLOYEE, level: AccessLevel.VIEW },
      },
    ],
  });

  console.log('📊 Created 6 activity log entries.');

  // 7. Email Logs
  await prisma.emailLog.createMany({
    data: [
      {
        userId: invitedUser.id,
        type: 'invite',
        status: 'queued',
        payload: { email: invitedUser.email, expiresAt: new Date(Date.now() + 48 * 3600000).toISOString() },
      },
      {
        userId: employee1.id,
        type: 'digest',
        status: 'sent',
        sentAt: new Date(),
        payload: { activityCount: 14 },
      },
    ],
  });

  console.log('✉️ Created 2 email log entries.');

  console.log('✅ Database seed completed successfully!');
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
