import os
import boto3
import json
import logging
import requests
import base64
import datetime
import time
import traceback
import sys
import uuid

from botocore.exceptions import ClientError


log_level = os.environ.get('LOG_LEVEL', "INFO")
env = os.environ.get("ENV")
logger = logging.getLogger()
logger.setLevel(log_level)

sfdcSecretName = os.getenv('PWS_SECRET_NAME')

aws_region = os.getenv('REGION_NAME', 'us-east-1')
logLevel = os.environ.get('LOG_LEVEL', "INFO")
enableCache = os.getenv('ENABLE_CACHE')
logger = logging.getLogger()
logger.setLevel(logLevel)

entity_parameter_mapping = {
    "product2": "product",
    "asset__c": "asset",
    "service_contract_ews_score__c": "scews",
    "contractlineitem": "cli",
    "servicecontract": "sc",
    "account": "account"
}

ssm_client = boto3.client('ssm', region_name=aws_region)
sqs_client = boto3.client('sqs', region_name=aws_region)

# Create a Secrets Manager client
session = boto3.session.Session()
secrets_client = session.client(
    service_name='secretsmanager',
    region_name=aws_region
)


eventbridge = session.client(
    service_name='events',
    region_name=aws_region
)


def lambda_handler(event, context):
    if not event.get("Records"):
        logger.info(f'event from InternaleventBus')
        return process_event(event, context)
    else:
        return_response = {}
        base_queue_name, queue_url = "", ""
        for record in event.get("Records", []):
            logger.info(f'message from sqs queue {record.get("eventSourceARN")}')
            if record.get("eventSource") == 'aws:sqs':
                return_response = process_event(json.loads(record.get("body")), context)
                queue_arn  = record.get("eventSourceARN")
                queue_name = queue_arn.split(':')[-1]
                if not base_queue_name == queue_name:
                    queue_url = sqs_client.get_queue_url(QueueName=queue_name)['QueueUrl']
                sqs_client.delete_message(
                    QueueUrl=queue_url,
                    ReceiptHandle=record['receiptHandle']
                )
        return return_response


def process_event(event, context):
    try:
        logger.info(f'event {event}')
        
        detail = event.get('detail', None)
        if not detail:
            detail = event.get("requestPayload", {}).get("detail")
            
        logger.info(f'detail: {detail}')

        entity = detail.get('payload').get('ChangeEventHeader').get('entityName', None)
        logger.info(f'entity: {entity}')

        changeType = detail.get('payload').get('ChangeEventHeader').get('changeType', None)
        logger.info(f'changeType: {changeType}')

        LastModifiedDate = detail.get('payload').get('LastModifiedDate', None)
        logger.info(f'LastModifiedDate: {LastModifiedDate}')

        commitUser = detail.get('payload').get('ChangeEventHeader').get('commitUser', None)
        logger.info(f'commitUser: {commitUser}')

        changedFields = detail.get('payload').get('ChangeEventHeader').get('changedFields', None)
        logger.info(f'changedFields: {changedFields}')
        
        row_id = detail.get('payload', {}).get('ChangeEventHeader', {}).get("recordIds", [])
        logger.info(f'row_id {row_id}')
        
        if not row_id:
            raise Exception("recordIds missing")
        parameters = get_parameter_value(f"{entity_parameter_mapping.get(entity.strip().lower())}-config-{env}")
        
        target_system_query_fields = parameters.get("queryFields", {})
        matched = False
        target_systems = []
        for target_system, query_fields in target_system_query_fields.items():
            for field in changedFields:
                if field.lower().strip() in query_fields:
                    matched = True
                    target_systems.append(target_system)
                    break
        if changeType in ['CREATE', 'DELETE', 'UNDELETE']:
            target_systems = [target_system for target_system in target_system_query_fields.keys()]
        if changeType == 'UPDATE' and not matched:
            logger.info("No Fields Matched with Event")
            return error_response(400, {"message": "No fields matched with requestd fields"})
        event_paylaod, status = fetch_data_from_salesforce(entity, row_id[0], parameters)

        if not status:
            return error_response(400, {"message": event_paylaod})
            
        payload = build_payload(event, event_paylaod, target_systems, parameters)
        
        push_event_to_bridge(payload, entity)
        
        return success_response(200, payload)
        

    except Exception as e:
        logger.exception(e)
        logger.info("Exception - " + str(e) + ' - ' + traceback.format_exc())
        raise e


def build_payload(event, payload, target_systems, parameters):
    
    detail = event.get('detail', None)
    if not detail:
        detail = event.get("requestPayload", {}).get("detail")
    entity = detail.get('payload').get('ChangeEventHeader').get('entityName', None)
    change_type = detail.get('payload').get('ChangeEventHeader').get('changeType', None)
    LastModifiedDate = detail.get('payload').get('LastModifiedDate', None)
    commit_user = detail.get('payload').get('ChangeEventHeader').get('commitUser', None)
    changed_fields = detail.get('payload').get('ChangeEventHeader').get('changedFields', None)
    row_id = detail.get('payload', {}).get('ChangeEventHeader', {}).get("recordIds", None)
    
    entity_object = parameters.get("mappings")
    
    transformed_changed_fields = []
    for i in entity_object.keys():
    
        for j in changed_fields:
            
            if i.lower().strip()== j.lower().strip():
                
                transformed_changed_fields.append(entity_object[i])

    salesforce_payload = dict()
    
    salesforce_payload['changeType'] = change_type
    salesforce_payload['commitUser'] = commit_user
    # TODO: how to get target Systems value from payload
    salesforce_payload['targetSystems'] = target_systems
    salesforce_payload['changedFields'] = transformed_changed_fields
    if change_type == 'DELETE':
        salesforce_payload['recordId'] = row_id
    salesforce_payload[entity] = payload
    
    return salesforce_payload


def sfdc_auth_init(secret):

    try:

        # global access_token
        sfdc_client_id = secret['sfdc_client_id']
        sfdc_client_secret = secret['sfdc_client_secret']
        sfdc_password = secret['sfdc_password']
        sfdc_security_token = secret['sfdc_security_token']
        sfdc_username = secret['sfdc_username']
        sfdc_base_url = secret['sfdc_base_url']

        logger.debug('Logged in user: ' + sfdc_username)

        if not sfdc_base_url or not sfdc_username or not sfdc_password or not sfdc_client_id or not sfdc_client_secret or not sfdc_security_token:
            logger.error(
                'sfdc_auth_init-One or more required environment variables missing.  Please check Lambda environment variables.')
            pass
        else:
            oauth_token_uri = sfdc_base_url + '/services/oauth2/token'

            oauth_request_data = {
                'grant_type': 'password',
                'client_id': sfdc_client_id,
                'client_secret': sfdc_client_secret,
                'username': sfdc_username,
                'password': sfdc_password + sfdc_security_token
            }

            # Log in to Salesforce.com and get access_token
            sfdc_oauth_result = requests.post(
                oauth_token_uri,
                data=oauth_request_data,
                headers={'Content-Type': 'application/x-www-form-urlencoded'}
            )
            if sfdc_oauth_result.status_code == 200:
                access_token = sfdc_oauth_result.json()['access_token']
                instanceurl = sfdc_oauth_result.json()['instance_url']
                logger.info(
                    'sfdc_auth_init-LOGIN SUCCESS to Salesforce.com with username-' + sfdc_username + ' and retrieved access_token')
                return access_token, instanceurl
            else:
                return 'sfdc_auth_init_LOGIN FAILED', None

    except Exception as e:

        logger.exception(f'e, {e}')
        logger.info("Exception - " + str(e) + ' - ' + traceback.format_exc())

        return 'Exception occured while authenticating with sfdc'


def success_response(status_code, response_body):

    response = dict()

    response['statusCode'] = status_code
    response['headers'] = {"content-type": "application/json"}
    response['body'] = json.dumps(response_body)

    return response
    
def error_response(status_code, response_body):

    response = dict()

    response['statusCode'] = status_code
    response['headers'] = {"content-type": "application/json"}
    response['body'] = json.dumps(response_body)

    return response


def get_secret():

    try:

        get_secret_value_response = secrets_client.get_secret_value(
            SecretId=sfdcSecretName
        )
    except ClientError as e:
        if e.response['Error']['Code'] in ['DecryptionFailureException',
                                          'InternalServiceErrorException',
                                          'InvalidParameterException',
                                          'InvalidRequestException',
                                          'ResourceNotFoundException']:
            raise e
    else:
        if 'SecretString' in get_secret_value_response:
            secret = get_secret_value_response['SecretString']
            return secret
        else:
            decoded_binary_secret = base64.b64decode(
                get_secret_value_response['SecretBinary'])
                
            return decoded_binary_secret


def fetch_data_from_salesforce(entity, row_id, parameters):
    try:
        secret = get_secret()
        secret = json.loads(secret)

        access_token, instance_url = sfdc_auth_init(secret)

        if not access_token or not instance_url:
            return 400, "access token request failed"

        request_headers = {
            "Authorization": 'Bearer' + ' ' + access_token,
            "Content-Type": "application/json"
        }

        query = generate_sfdc_query(entity, row_id, parameters)
        query_url = f"{instance_url}{query}"
        queryresult = requests.get(
            url=query_url, headers=request_headers, 
            timeout=600
        )
        logger.info(f"{queryresult.content}")
        event_payload = json.loads(queryresult.text)

        
        if queryresult.status_code == 200:
            return convert_sfdc_payload(entity, event_payload, parameters), True
        else:
            return 'Coudn\'t fetch results', False

    except Exception as e:

        logger.exception(e)
        logger.info("Exception - " + str(e) + ' - ' + traceback.format_exc())

        return 'Exception occured', False


def convert_sfdc_payload(entity, payload, parameters):
    parameter_name = f"{entity}-config-{env}"
    entity_object = parameters.get("mappings")
    records = payload.get("records", [])
    results = []
    for record in records:
        if "attributes" in record:
            del record["attributes"]
        result = dict()
        for key in record.keys():
            nkey = key.lower()
            if nkey not in entity_object.keys():
                result[key] = record[key]
            else:
                result[entity_object[nkey]] = record[key]
        results.append(result)
    return results


def get_parameter_value(param_name):
    # Get the requested parameter
    response = ssm_client.get_parameter(Name=param_name, WithDecryption=True)
    logger.info(f'parameter response {response}')
    # Store the parameterValue in a variable
    parameterValue = response['Parameter']['Value']
    parameterValue = json.loads(parameterValue)
    return parameterValue
    


def push_event_to_bridge(payload, entity):
        
    event_bus_arn = os.getenv('EVENT_BUS_ARN')
    cloudEvent = {}
    cloudEvent['id'] = str(uuid.uuid4())
    cloudEvent['source'] =  f"urn:adsk.dpe.crm:moniker:{os.getenv('SERVICE_ID')}"
    cloudEvent['specversion'] = "1.0"
    cloudEvent['type'] = f"adsk.cip.publish-salesforce-object-service:{os.getenv('ACCOUNT')}.created-updated-delete-undelete-1.0.0"
    cloudEvent['subject'] = f"urn:adsk.cip.publish-salesforce-object-service:{env}:{os.getenv('ACCOUNT')}:{os.getenv('SERVICE_SPECIFIC_STRING')}"
    cloudEvent['time'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
    cloudEvent['dataschema'] = os.getenv('DATA_SCHEMA_URL')
    cloudEvent['tracebaggage'] = ""
    cloudEvent['traceparent'] = ""
    cloudEvent['tracestate'] = ""
    cloudEvent['sequence'] = ""
    cloudEvent['data'] = payload
    
    entry = {
        "Detail": json.dumps(cloudEvent),
        "DetailType": "salesforce-object-change",
        "EventBusName": os.getenv('EVENT_BUS_NAME'),
        "Resources": [event_bus_arn],
        "Source": "salesforce"
    }
    logger.info(f'entry, {entry}')

    result = eventbridge.put_events(Entries=[entry])
    
    if result['FailedEntryCount'] < 0 :
            raise Exception('FailedEntryCount less than zero')

    return result
    

def generate_sfdc_query(entity, row_id, parameters):
    query_fields = ", ".join(parameters.get("mappings", {}).keys())
    return f"/services/data/v50.0/query?q=select {query_fields} from {entity} where id='{row_id}'"